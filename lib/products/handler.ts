// lib/products/handlers.ts
// All product-related API logic.
// Prices are stored in CENTS (integers) — divide by 100 for display.

import { NextRequest } from "next/server";
import { db } from "@/lib/DB/prisma";
import { getCurrentUser } from "@/lib/auth/JWT";
import {
  ok,
  created,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  validationError,
  paginate,
} from "@/lib/api/response";
import {
  ProductSchema,
  ProductQuerySchema,
  ProductVariantSchema,
} from "@/lib/validation/schemas";
import { Role } from "@prisma/client";
import { getMaintenance } from "@/lib/site/settings";
import { z } from "zod";

// ─── HELPERS ─────────────────────────────────────────────────

function isAdmin(role: Role) {
  return role === Role.ADMIN;
}

// Sorting by price: Prisma can't ORDER BY the cheapest variant of a product,
// so we work out the order here (the catalogue is small) and page through it.
async function idsSortedByPrice(where: any, descending: boolean): Promise<string[]> {
  const rows = await db.product.findMany({
    where,
    select: { id: true, variants: { select: { price: true } } },
  });
  const keyed = rows.map((r) => ({
    id: r.id,
    min: r.variants.length ? Math.min(...r.variants.map((v) => v.price)) : Number.MAX_SAFE_INTEGER,
  }));
  keyed.sort((a, b) => (descending ? b.min - a.min : a.min - b.min));
  return keyed.map((r) => r.id);
}

// Formats a product for API response — converts cents to readable format
// and computes useful derived fields (avgRating, minPrice, inStock)
function formatProduct(product: any) {
  const variants = product.variants ?? [];

  const avgRating =
    product.reviews?.length > 0
      ? product.reviews.reduce((sum: number, r: any) => sum + r.rating, 0) /
        product.reviews.length
      : null;

  const minPrice = variants.length > 0
    ? Math.min(...variants.map((v: any) => v.price))
    : null;

  const maxPrice = variants.length > 0
    ? Math.max(...variants.map((v: any) => v.price))
    : null;

  const totalStock = variants.reduce(
    (sum: number, v: any) => sum + v.stock,
    0
  );

  return {
    ...product,
    avgRating:   avgRating ? Math.round(avgRating * 10) / 10 : null,
    reviewCount: product.reviews?.length ?? 0,
    minPrice,   // in cents
    maxPrice,   // in cents
    inStock:    totalStock > 0,
    totalStock,
    reviews: undefined, // don't expose full reviews in list view
  };
}

// ─── LIST PRODUCTS ───────────────────────────────────────────
// GET /api/products
// Public. Supports filtering, searching, sorting, pagination.

export async function handleGetProducts(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const query = ProductQuerySchema.safeParse(
    Object.fromEntries(searchParams)
  );
  if (!query.success) return validationError(query.error);

  // Site closed: show no products, and tell the page why
  const maint = await getMaintenance();
  if (maint.enabled) {
    return ok({
      items: [],
      meta: paginate(0, query.data.page, query.data.limit),
      maintenance: { enabled: true, message: maint.message },
    });
  }

  const {
    page, limit, category, search,
    minPrice, maxPrice, color, length,
    laceType, sortBy,
  } = query.data;

  // Build dynamic WHERE clause
  const where: any = { isActive: true }; // customers only see active products

  if (category) {
    where.category = { slug: category };
  }

  if (search) {
    where.OR = [
      { name:        { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { brand:       { contains: search, mode: "insensitive" } },
    ];
  }

  // Variant-level filters — only return products that have
  // at least one matching variant
  const variantFilter: any = {};
  if (minPrice !== undefined) variantFilter.price = { ...variantFilter.price, gte: minPrice };
  if (maxPrice !== undefined) variantFilter.price = { ...variantFilter.price, lte: maxPrice };
  if (color)    variantFilter.color    = { contains: color,    mode: "insensitive" };
  if (length) {
    const lengths = length.split(",").map(l => l.trim()).filter(Boolean);
    if (lengths.length) variantFilter.length = { in: lengths };
  }
  if (laceType) {
    const laces = laceType.split(",").map(l => l.trim()).filter(Boolean);
    if (laces.length) {
      variantFilter.OR = laces.map(l => ({ laceType: { equals: l, mode: "insensitive" } }));
    }
  }

  if (Object.keys(variantFilter).length > 0) {
    where.variants = { some: variantFilter };
  }

  const priceSort = sortBy === "price_asc" || sortBy === "price_desc";
  const idOrder: string[] | null = priceSort ? await idsSortedByPrice(where, sortBy === "price_desc") : null;
  const pageIds = idOrder ? idOrder.slice((page - 1) * limit, page * limit) : null;

  // Run as two separate queries — Neon serverless doesn't support interactive transactions
  const total    = idOrder ? idOrder.length : await db.product.count({ where });
  const products = await db.product.findMany({
    where: pageIds ? { id: { in: pageIds } } : where,
    ...(pageIds ? {} : { orderBy: { createdAt: "desc" as const }, skip: (page - 1) * limit, take: limit }),
    include: {
      category: { select: { id: true, name: true, slug: true } },
      images:   { select: { id: true, url: true }, orderBy: { createdAt: "asc" }, take: 1 },
      variants: {
        select: {
          id:       true,
          sku:      true,
          price:    true,
          stock:    true,
          color:    true,
          length:   true,
          density:  true,
          laceType: true,
          capSize:  true,
          curlType: true,
        },
      },
      reviews: { select: { rating: true } },
    },
  });

  const ordered = pageIds ? pageIds.map((id) => products.find((p) => p.id === id)).filter(Boolean) as typeof products : products;

  return ok({
    items: ordered.map(formatProduct),
    meta:  paginate(total, page, limit),
  });
}


// ─── LIST ALL PRODUCTS (ADMIN) ───────────────────────────────
// GET /api/admin/products
// Admin only. Returns ALL products including hidden (isActive: false).

export async function handleGetAllProducts(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const query = ProductQuerySchema.safeParse(Object.fromEntries(searchParams));
  if (!query.success) return validationError(query.error);

  const { page, limit, search, category, sortBy } = query.data;

  // Admin sees ALL products — no isActive filter
  const where: any = {};
  if (category) where.category = { slug: category };
  if (search) {
    where.OR = [
      { name:        { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  const priceSort = sortBy === "price_asc" || sortBy === "price_desc";
  const idOrder: string[] | null = priceSort ? await idsSortedByPrice(where, sortBy === "price_desc") : null;
  const pageIds = idOrder ? idOrder.slice((page - 1) * limit, page * limit) : null;

  const total    = idOrder ? idOrder.length : await db.product.count({ where });
  const products = await db.product.findMany({
    where: pageIds ? { id: { in: pageIds } } : where,
    ...(pageIds ? {} : { orderBy: { createdAt: "desc" as const }, skip: (page - 1) * limit, take: limit }),
    include: {
      category: { select: { id: true, name: true, slug: true } },
      // Admin needs EVERY image (the editor shows and removes them); cards use images[0]
      images:   { select: { id: true, url: true }, orderBy: { createdAt: "asc" } },
      variants: {
        select: { id: true, sku: true, price: true, stock: true, color: true, length: true, curlType: true },
      },
      reviews: { select: { rating: true } },
    },
  });

  const ordered = pageIds ? pageIds.map((id) => products.find((p) => p.id === id)).filter(Boolean) as typeof products : products;

  return ok({
    items: ordered.map(formatProduct),
    meta:  paginate(total, page, limit),
  });
}

// ─── GET SINGLE PRODUCT ──────────────────────────────────────
// GET /api/products/[slug]
// Public. Returns full product with all variants, images, and reviews.

export async function handleGetProduct(
  _req: NextRequest,
  slug: string
) {
  const product = await db.product.findUnique({
    where: { slug },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      images:   { select: { id: true, url: true }, orderBy: { createdAt: "asc" } },
      variants: {
        orderBy: { price: "asc" },
        select: {
          id:       true,
          sku:      true,
          price:    true,
          stock:    true,
          color:    true,
          length:   true,
          density:  true,
          laceType: true,
          capSize:  true,
          curlType: true,
        },
      },
      reviews: {
        orderBy: { createdAt: "desc" },
        take:    20,
        select: {
          id:        true,
          rating:    true,
          comment:   true,
          verified:  true,
          createdAt: true,
          user: { select: { name: true } },
        },
      },
    },
  });

  if (!product) return notFound("Product not found");

  return ok(formatProduct(product));
}

// ─── CREATE PRODUCT (ADMIN) ──────────────────────────────────
// POST /api/admin/products

export async function handleCreateProduct(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const body = await req.json().catch(() => null);
  if (!body) return badRequest("Invalid JSON body");

  const parsed = ProductSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  const { variants, ...productData } = parsed.data;

  if (!variants || variants.length === 0) {
    return badRequest("At least one variant is required");
  }

  // Check slug is unique
  const existing = await db.product.findUnique({
    where: { slug: productData.slug },
  });
  if (existing) return conflict("A product with this slug already exists");

  // Validate category exists
  const category = await db.category.findUnique({
    where: { id: productData.categoryId },
  });
  if (!category) return badRequest("Category not found");

  // Check all SKUs are unique
  const skus = variants.map((v) => v.sku);
  const existingVariants = await db.productVariant.findMany({
    where: { sku: { in: skus } },
    select: { sku: true },
  });
  if (existingVariants.length > 0) {
    return conflict(
      `SKU(s) already in use: ${existingVariants.map((v) => v.sku).join(", ")}`
    );
  }

  const product = await db.product.create({
    data: {
      ...productData,
      variants: { create: variants },
    },
    include: {
      category: { select: { name: true, slug: true } },
      variants: true,
      images:   true,
    },
  });

  return created(product, "Product created successfully");
}

// ─── UPDATE PRODUCT (ADMIN) ──────────────────────────────────
// PATCH /api/admin/products/[id]

export async function handleUpdateProduct(
  req: NextRequest,
  id: string
) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const body = await req.json().catch(() => null);
  if (!body) return badRequest("Invalid JSON body");

  // Partial update — all fields optional
  const parsed = ProductSchema.partial().safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  const existing = await db.product.findUnique({ where: { id } });
  if (!existing) return notFound("Product not found");

  // If slug is being changed, check it's not taken
  if (parsed.data.slug && parsed.data.slug !== existing.slug) {
    const slugTaken = await db.product.findUnique({
      where: { slug: parsed.data.slug },
    });
    if (slugTaken) return conflict("This slug is already in use");
  }

  const { variants, categoryId, ...productData } = parsed.data;

  // Prisma's update only accepts the category as a relation, not a raw categoryId
  if (categoryId && categoryId !== existing.categoryId) {
    const category = await db.category.findUnique({ where: { id: categoryId } });
    if (!category) return badRequest("Category not found");
  }

  const product = await db.product.update({
    where: { id },
    data:  {
      ...productData,
      ...(categoryId ? { category: { connect: { id: categoryId } } } : {}),
    },
    include: {
      category: { select: { name: true, slug: true } },
      variants: true,
      images:   true,
    },
  });

  return ok(product, "Product updated successfully");
}

// ─── DELETE PRODUCT (ADMIN) ──────────────────────────────────
// DELETE /api/admin/products/[id]
// Soft-delete by checking if it has orders, hard delete if not.

export async function handleDeleteProduct(
  req: NextRequest,
  id: string
) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const product = await db.product.findUnique({
    where:   { id },
    include: { variants: { include: { orderItems: { take: 1 } } } },
  });
  if (!product) return notFound("Product not found");

  // Check if any variant has been ordered
  const hasOrders = product.variants.some((v) => v.orderItems.length > 0);

  if (hasOrders) {
    // Can't hard delete — would break order history. Refuse and let admin use PATCH isActive:false instead.
    return badRequest(
      "This product has existing orders and cannot be permanently deleted. Use the Hide option to remove it from the shop."
    );
  }

  // Safe to hard delete — no orders reference this product
  await db.product.delete({ where: { id } });
  return ok(null, "Product deleted successfully");
}

// ─── ADD VARIANT (ADMIN) ─────────────────────────────────────
// POST /api/admin/products/[id]/variants

export async function handleAddVariant(
  req: NextRequest,
  productId: string
) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const body = await req.json().catch(() => null);
  if (!body) return badRequest("Invalid JSON body");

  const parsed = ProductVariantSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product) return notFound("Product not found");

  const skuExists = await db.productVariant.findUnique({
    where: { sku: parsed.data.sku },
  });
  if (skuExists) return conflict("This SKU is already in use");

  const variant = await db.productVariant.create({
    data: { ...parsed.data, productId },
  });

  return created(variant, "Variant added successfully");
}

// ─── UPDATE VARIANT (ADMIN) ──────────────────────────────────
// PATCH /api/admin/products/[id]/variants/[variantId]

export async function handleUpdateVariant(
  req: NextRequest,
  productId: string,
  variantId: string
) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const body = await req.json().catch(() => null);
  if (!body) return badRequest("Invalid JSON body");

  const parsed = ProductVariantSchema.partial().safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  const variant = await db.productVariant.findFirst({
    where: { id: variantId, productId },
  });
  if (!variant) return notFound("Variant not found");

  const updated = await db.productVariant.update({
    where: { id: variantId },
    data:  parsed.data,
  });

  return ok(updated, "Variant updated");
}
// ─── DELETE VARIANT (ADMIN) ──────────────────────────────────
// DELETE /api/admin/products/[id]/variants/[variantId]

export async function handleDeleteVariant(
  req: NextRequest,
  productId: string,
  variantId: string
) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const variant = await db.productVariant.findFirst({
    where:   { id: variantId, productId },
    include: { orderItems: { take: 1 } },
  });
  if (!variant) return notFound("Variant not found");

  // If variant has been ordered — set stock to 0 instead of deleting
  if (variant.orderItems.length > 0) {
    await db.productVariant.update({
      where: { id: variantId },
      data:  { stock: 0 },
    });
    return ok(null, "Variant has existing orders — stock set to 0.");
  }

  await db.productVariant.delete({ where: { id: variantId } });
  return ok(null, "Variant deleted");
}



// ─── UPDATE STOCK (ADMIN) ────────────────────────────────────
// PATCH /api/admin/products/[id]/variants/[variantId]/stock

export async function handleUpdateStock(
  req: NextRequest,
  productId: string,
  variantId: string
) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const body = await req.json().catch(() => null);
  const { stock } = z.object({
    stock: z.number().int().min(0, "Stock cannot be negative"),
  }).parse(body);

  const variant = await db.productVariant.findFirst({
    where: { id: variantId, productId },
  });
  if (!variant) return notFound("Variant not found");

  const updated = await db.productVariant.update({
    where: { id: variantId },
    data:  { stock },
  });

  return ok(updated, `Stock updated to ${stock}`);
}

// ─── ADD IMAGE (ADMIN) ───────────────────────────────────────
// POST /api/admin/products/[id]/images

export async function handleAddImage(
  req: NextRequest,
  productId: string
) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const body = await req.json().catch(() => null);
  const parsed = z.object({
    url: z.string().url("Must be a valid URL"),
  }).safeParse(body);

  if (!parsed.success) return validationError(parsed.error);

  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product) return notFound("Product not found");

  const image = await db.productImage.create({
    data: { productId, url: parsed.data.url },
  });

  return created(image, "Image added");
}

// ─── DELETE IMAGE (ADMIN) ────────────────────────────────────
// DELETE /api/admin/products/[id]/images/[imageId]

export async function handleDeleteImage(
  req: NextRequest,
  productId: string,
  imageId: string
) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const image = await db.productImage.findFirst({
    where: { id: imageId, productId },
  });
  if (!image) return notFound("Image not found");

  await db.productImage.delete({ where: { id: imageId } });
  return ok(null, "Image deleted");
}

// ─── FEATURED PRODUCTS (home page "Featured Wigs") ───────────
// GET /api/featured-products
// Public. The (max 4) products the admin starred. If none are starred, falls back to the 4 newest.

const CARD_INCLUDE: any = {
  category: { select: { id: true, name: true, slug: true } },
  images:   { select: { id: true, url: true }, orderBy: { createdAt: "asc" }, take: 1 },
  variants: { select: { id: true, sku: true, price: true, stock: true, color: true, length: true, curlType: true } },
  reviews:  { select: { rating: true } },
};

export async function handleGetFeaturedProducts(_req: NextRequest) {
  // Site closed: show no products
  if ((await getMaintenance()).enabled) return ok([]);

  let products: any[] = await db.product.findMany({
    where:   { isActive: true, featured: true },
    orderBy: { createdAt: "desc" },
    take:    4,
    include: CARD_INCLUDE,
  } as any);
  if (products.length === 0) {
    products = await db.product.findMany({
      where:   { isActive: true },
      orderBy: { createdAt: "desc" },
      take:    4,
      include: CARD_INCLUDE,
    } as any);
  }
  return ok(products.map(formatProduct));
}

// ─── SET FEATURED (ADMIN) ────────────────────────────────────
// POST /api/admin/products/[id]/featured   body: { featured: boolean }
// At most 4 products can be featured at once.

export async function handleSetFeatured(req: NextRequest, id: string) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const body = await req.json().catch(() => null);
  const parsed = z.object({ featured: z.boolean() }).safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  const product: any = await db.product.findUnique({ where: { id } });
  if (!product) return notFound("Product not found");

  if (parsed.data.featured && !product.featured) {
    const count = await (db.product as any).count({ where: { featured: true } });
    if (count >= 4) return badRequest("You can only feature 4 products. Un-star one first.");
  }

  const updated = await db.product.update({ where: { id }, data: { featured: parsed.data.featured } as any });
  return ok({ id: updated.id, featured: parsed.data.featured }, parsed.data.featured ? "Product featured" : "Product removed from featured");
}

// ─── LIST CATEGORIES ─────────────────────────────────────────
// GET /api/categories

export async function handleGetCategories(_req: NextRequest) {
  const categories = await db.category.findMany({
    include: {
      _count: { select: { products: true } },
    },
    orderBy: { name: "asc" },
  });

  return ok(categories);
}

// ─── CREATE CATEGORY (ADMIN) ─────────────────────────────────
// POST /api/categories

export async function handleCreateCategory(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const body = await req.json().catch(() => null);
  const parsed = z.object({
    name: z.string().min(2).max(100),
    slug: z.string().regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers and hyphens only"),
  }).safeParse(body);

  if (!parsed.success) return validationError(parsed.error);

  const existing = await db.category.findUnique({
    where: { slug: parsed.data.slug },
  });
  if (existing) return conflict("A category with this slug already exists");

  const category = await db.category.create({ data: parsed.data });
  return created(category, "Category created");
}

// ─── UPDATE CATEGORY (ADMIN) ─────────────────────────────────
// PATCH /api/categories/[id]

export async function handleUpdateCategory(
  req: NextRequest,
  id: string
) {
  const user = await getCurrentUser(req);
  if (!user) return unauthorized();
  if (!isAdmin(user.role)) return forbidden("Admin access required");

  const body = await req.json().catch(() => null);
  const parsed = z.object({
    name: z.string().min(2).max(100).optional(),
    slug: z.string().regex(/^[a-z0-9-]+$/).optional(),
  }).safeParse(body);

  if (!parsed.success) return validationError(parsed.error);

  const category = await db.category.findUnique({ where: { id } });
  if (!category) return notFound("Category not found");

  const updated = await db.category.update({
    where: { id },
    data:  parsed.data,
  });

  return ok(updated, "Category updated");
}
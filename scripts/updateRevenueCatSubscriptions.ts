import { getUncachableRevenueCatClient } from "./revenueCatClient";

import {
  listProducts,
  createProduct,
  deleteProduct,
  listEntitlements,
  attachProductsToEntitlement,
  detachProductsFromEntitlement,
  listOfferings,
  listPackages,
  createPackages,
  attachProductsToPackage,
  detachProductsFromPackage,
  deletePackageFromOffering,
  type Product,
} from "replit-revenuecat-v2";

const PROJECT_ID = process.env.REVENUECAT_PROJECT_ID!;

const MONTHLY_PRODUCT_ID = "aina_monthly";
const MONTHLY_DISPLAY_NAME = "Aina Monthly";
const MONTHLY_DURATION = "P1M";
const MONTHLY_PRICES = [
  { amount_micros: 6990000, currency: "USD" },
  { amount_micros: 5990000, currency: "EUR" },
];

const ANNUAL_PRODUCT_ID = "aina_annual";
const ANNUAL_DISPLAY_NAME = "Aina Annual";
const ANNUAL_DURATION = "P1Y";
const ANNUAL_PRICES = [
  { amount_micros: 59990000, currency: "USD" },
  { amount_micros: 49990000, currency: "EUR" },
];

const ENTITLEMENT_ID = "premium_guides";

type TestStorePricesResponse = {
  object: string;
  prices: { amount_micros: number; currency: string }[];
};

async function updateSubscriptions() {
  const client = await getUncachableRevenueCatClient();

  const { data: products, error: listErr } = await listProducts({
    client,
    path: { project_id: PROJECT_ID },
    query: { limit: 50 },
  });
  if (listErr) throw new Error("Failed to list products");

  const existingProducts = products.items || [];
  console.log("Existing products:", existingProducts.map((p: Product) => p.identifier));

  const testStoreAppId = process.env.REVENUECAT_TEST_STORE_APP_ID!;
  const iosAppId = process.env.REVENUECAT_APPLE_APP_STORE_APP_ID!;
  const androidAppId = process.env.REVENUECAT_GOOGLE_PLAY_STORE_APP_ID!;

  async function createProductIfNeeded(identifier: string, displayName: string, duration: string, prices: { amount_micros: number; currency: string }[]) {
    const existing = existingProducts.find((p: Product) => p.identifier === identifier);
    if (existing) {
      console.log(`Product ${identifier} already exists:`, existing.id);
      return existing;
    }

    const { data: testProd, error: testErr } = await createProduct({
      client,
      path: { project_id: PROJECT_ID },
      body: {
        store_identifier: identifier,
        app_id: testStoreAppId,
        type: "subscription",
        display_name: displayName,
        title: displayName,
        subscription: { duration },
      } as any,
    });
    if (testErr) throw new Error(`Failed to create test store product ${identifier}: ${JSON.stringify(testErr)}`);
    console.log(`Created test store product ${identifier}:`, testProd.id);

    await client.post({
      url: "/projects/{project_id}/products/{product_id}/test_store_prices" as any,
      path: { project_id: PROJECT_ID, product_id: testProd.id },
      body: { prices },
    } as any);
    console.log(`Set prices for ${identifier}`);

    const { data: iosProd, error: iosErr } = await createProduct({
      client,
      path: { project_id: PROJECT_ID },
      body: {
        store_identifier: identifier,
        app_id: iosAppId,
        type: "subscription",
        display_name: displayName,
      },
    });
    if (iosErr) console.warn(`iOS product ${identifier} may already exist or error:`, iosErr);
    else console.log(`Created iOS product ${identifier}:`, iosProd.id);

    const { data: androidProd, error: androidErr } = await createProduct({
      client,
      path: { project_id: PROJECT_ID },
      body: {
        store_identifier: identifier,
        app_id: androidAppId,
        type: "subscription",
        display_name: displayName,
      },
    });
    if (androidErr) console.warn(`Android product ${identifier} may already exist or error:`, androidErr);
    else console.log(`Created Android product ${identifier}:`, androidProd.id);

    return testProd;
  }

  const monthlyProd = await createProductIfNeeded(MONTHLY_PRODUCT_ID, MONTHLY_DISPLAY_NAME, MONTHLY_DURATION, MONTHLY_PRICES);
  const annualProd = await createProductIfNeeded(ANNUAL_PRODUCT_ID, ANNUAL_DISPLAY_NAME, ANNUAL_DURATION, ANNUAL_PRICES);

  const { data: refreshedProducts } = await listProducts({
    client,
    path: { project_id: PROJECT_ID },
    query: { limit: 50 },
  });
  const allProducts = refreshedProducts?.items || [];

  const monthlyProductIds = allProducts.filter((p: Product) => p.identifier === MONTHLY_PRODUCT_ID).map((p: Product) => p.id);
  const annualProductIds = allProducts.filter((p: Product) => p.identifier === ANNUAL_PRODUCT_ID).map((p: Product) => p.id);

  const { data: entitlements } = await listEntitlements({
    client,
    path: { project_id: PROJECT_ID },
    query: { limit: 20 },
  });
  const entitlement = entitlements?.items?.find((e: any) => e.lookup_key === ENTITLEMENT_ID);
  if (!entitlement) throw new Error("Entitlement not found");

  console.log("Attaching new products to entitlement...");
  const allNewIds = [...monthlyProductIds, ...annualProductIds];
  if (allNewIds.length > 0) {
    await attachProductsToEntitlement({
      client,
      path: { project_id: PROJECT_ID, entitlement_id: entitlement.id },
      body: { product_ids: allNewIds },
    });
    console.log("Attached", allNewIds.length, "products to entitlement");
  }

  const { data: offerings } = await listOfferings({
    client,
    path: { project_id: PROJECT_ID },
    query: { limit: 20 },
  });
  const defaultOffering = offerings?.items?.find((o: any) => o.lookup_key === "default");
  if (!defaultOffering) throw new Error("Default offering not found");

  const { data: existingPackages } = await listPackages({
    client,
    path: { project_id: PROJECT_ID, offering_id: defaultOffering.id },
    query: { limit: 20 },
  });
  const existingPkgs = existingPackages?.items || [];
  console.log("Existing packages:", existingPkgs.map((p: any) => p.lookup_key));

  async function ensurePackage(lookupKey: string, displayName: string, productIds: string[]) {
    let pkg = existingPkgs.find((p: any) => p.lookup_key === lookupKey);
    if (!pkg) {
      const { data: newPkg, error: pkgErr } = await createPackages({
        client,
        path: { project_id: PROJECT_ID, offering_id: defaultOffering.id },
        body: { lookup_key: lookupKey, display_name: displayName, position: lookupKey === "$rc_monthly" ? 0 : 1 },
      });
      if (pkgErr) throw new Error(`Failed to create package ${lookupKey}: ${JSON.stringify(pkgErr)}`);
      pkg = newPkg;
      console.log(`Created package ${lookupKey}:`, pkg.id);
    } else {
      console.log(`Package ${lookupKey} exists:`, pkg.id);
    }

    if (productIds.length > 0) {
      await attachProductsToPackage({
        client,
        path: { project_id: PROJECT_ID, offering_id: defaultOffering.id, package_id: pkg.id },
        body: { products: productIds.map((id: string) => ({ product_id: id })) },
      });
      console.log(`Attached ${productIds.length} products to package ${lookupKey}`);
    }

    return pkg;
  }

  await ensurePackage("$rc_monthly", "Monthly", monthlyProductIds);
  await ensurePackage("$rc_annual", "Annual", annualProductIds);

  const oldLifetimePkg = existingPkgs.find((p: any) => p.lookup_key === "$rc_lifetime");
  if (oldLifetimePkg) {
    try {
      await deletePackageFromOffering({
        client,
        path: { project_id: PROJECT_ID, offering_id: defaultOffering.id, package_id: oldLifetimePkg.id },
      });
      console.log("Deleted old lifetime package");
    } catch (e) {
      console.warn("Could not delete lifetime package:", e);
    }
  }

  const oldProducts = allProducts.filter((p: Product) =>
    p.identifier === "guide_unlock" || p.identifier === "guide_unlock:lifetime"
  );
  for (const oldProd of oldProducts) {
    try {
      await detachProductsFromEntitlement({
        client,
        path: { project_id: PROJECT_ID, entitlement_id: entitlement.id },
        body: { product_ids: [oldProd.id] },
      });
      console.log(`Detached old product ${oldProd.identifier} from entitlement`);
    } catch {}
    try {
      await deleteProduct({
        client,
        path: { project_id: PROJECT_ID, product_id: oldProd.id },
      });
      console.log(`Deleted old product ${oldProd.identifier}`);
    } catch (e) {
      console.warn(`Could not delete old product ${oldProd.identifier}:`, e);
    }
  }

  console.log("\nDone! RevenueCat now has:");
  console.log("- Monthly subscription: $6.99/mo (aina_monthly)");
  console.log("- Annual subscription: $59.99/yr (aina_annual)");
  console.log("- Both attached to premium_guides entitlement");
}

updateSubscriptions().catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});

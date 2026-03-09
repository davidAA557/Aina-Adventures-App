import { getUncachableRevenueCatClient } from "./revenueCatClient";
import { listApps, createProduct } from "replit-revenuecat-v2";

const PROJECT_ID = process.env.REVENUECAT_PROJECT_ID!;

async function fixAndroid() {
  const client = await getUncachableRevenueCatClient();

  const { data: apps } = await listApps({
    client,
    path: { project_id: PROJECT_ID },
    query: { limit: 20 },
  });

  const playStoreApp = apps?.items?.find((a: any) => a.type === "play_store");
  if (!playStoreApp) {
    console.log("No Play Store app found, skipping Android products");
    return;
  }

  const products = [
    { identifier: "aina_monthly:monthly", displayName: "Aina Monthly" },
    { identifier: "aina_annual:annual", displayName: "Aina Annual" },
  ];

  for (const p of products) {
    const { data, error } = await createProduct({
      client,
      path: { project_id: PROJECT_ID },
      body: {
        store_identifier: p.identifier,
        app_id: playStoreApp.id,
        type: "subscription",
        display_name: p.displayName,
      },
    });
    if (error) {
      console.warn(`Android product ${p.identifier}:`, error);
    } else {
      console.log(`Created Android product ${p.identifier}:`, data.id);
    }
  }
}

fixAndroid().catch(console.error);

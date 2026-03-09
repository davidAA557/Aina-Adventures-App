import { sql } from "drizzle-orm";
import { pgTable, text, varchar, serial, boolean, doublePrecision, timestamp, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export const partnerBusinesses = pgTable("partner_businesses", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  category: varchar("category", { length: 50 }).notNull(),
  description: text("description"),
  address: text("address"),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  website: varchar("website", { length: 500 }),
  phone: varchar("phone", { length: 50 }),
  isActive: boolean("is_active").default(true),
  subscriptionTier: varchar("subscription_tier", { length: 50 }).default("basic"),
  specials: text("specials"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertPartnerBusinessSchema = createInsertSchema(partnerBusinesses).omit({
  id: true,
  createdAt: true,
});

export type InsertPartnerBusiness = z.infer<typeof insertPartnerBusinessSchema>;
export type PartnerBusiness = typeof partnerBusinesses.$inferSelect;

export const usageTracking = pgTable("usage_tracking", {
  id: serial("id").primaryKey(),
  deviceId: varchar("device_id", { length: 255 }).notNull(),
  messageCount: integer("message_count").default(0).notNull(),
  lastReset: timestamp("last_reset").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export type UsageTracking = typeof usageTracking.$inferSelect;

export const partnerAccounts = pgTable("partner_accounts", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  businessId: integer("business_id").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertPartnerAccountSchema = createInsertSchema(partnerAccounts).omit({
  id: true,
  createdAt: true,
});

export type InsertPartnerAccount = z.infer<typeof insertPartnerAccountSchema>;
export type PartnerAccount = typeof partnerAccounts.$inferSelect;

import type { Express, Request, Response } from "express";
import express from "express";
import { createServer, type Server } from "node:http";
import { sendToGuide, generateProximityComment, generateItinerary, type GuideId, type ItineraryPreferences } from "./grokService";
import { getOahuWeather, getSpotWeather } from "./weatherService";
import { mintVoiceToken } from "./voiceService";
import multer from "multer";
import * as path from "path";
import * as fs from "fs";
import pg from "pg";

const VALID_GUIDES = new Set(["pono", "asahi", "leilani", "koa"]);

let weatherCache: { data: any; timestamp: number } | null = null;
const CACHE_TTL = 10 * 60 * 1000;

const uploadsDir = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || ".jpg";
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = /^(image|video)\//;
    if (allowed.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only image and video files are allowed"));
    }
  },
});

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

export async function registerRoutes(app: Express): Promise<Server> {
  app.use("/uploads", express.static(uploadsDir));
  app.get("/api/weather", async (_req: Request, res: Response) => {
    try {
      if (weatherCache && Date.now() - weatherCache.timestamp < CACHE_TTL) {
        return res.json(weatherCache.data);
      }

      const weather = await getOahuWeather();
      weatherCache = { data: weather, timestamp: Date.now() };
      return res.json(weather);
    } catch (err: any) {
      console.error("Weather API error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to fetch weather" });
    }
  });

  app.get("/api/weather/spot", async (req: Request, res: Response) => {
    try {
      const lat = parseFloat(req.query.lat as string);
      const lon = parseFloat(req.query.lon as string);

      if (isNaN(lat) || isNaN(lon)) {
        return res.status(400).json({ error: "Valid lat and lon query params required" });
      }

      const weather = await getSpotWeather(lat, lon);
      return res.json(weather);
    } catch (err: any) {
      console.error("Spot weather API error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to fetch spot weather" });
    }
  });

  const FREE_GUIDE_ID = "pono";
  const PREMIUM_GUIDES = new Set(["asahi", "leilani", "koa"]);

  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const { guideId, messages } = req.body;

      if (!guideId || !VALID_GUIDES.has(guideId)) {
        return res.status(400).json({ error: "Invalid guide ID" });
      }

      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "Messages array is required" });
      }

      for (const msg of messages) {
        if (!msg.role || !msg.content || typeof msg.content !== "string") {
          return res.status(400).json({ error: "Invalid message format" });
        }
        if (!["user", "assistant"].includes(msg.role)) {
          return res.status(400).json({ error: "Invalid message role" });
        }
        if (msg.content.length > 2000) {
          return res.status(400).json({ error: "Message too long" });
        }
      }

      if (messages.length > 50) {
        return res.status(400).json({ error: "Too many messages" });
      }

      const reply = await sendToGuide(guideId as GuideId, messages);
      return res.json({ reply });
    } catch (err: any) {
      console.error("Chat API error:", err.message);
      return res.status(500).json({ error: err.message || "Internal server error" });
    }
  });

  app.post("/api/chat/proximity", async (req: Request, res: Response) => {
    try {
      const { guideId, spotName, spotType, spotDescription, userDistance, spotsOnRoute } = req.body;

      if (!guideId || !VALID_GUIDES.has(guideId)) {
        return res.status(400).json({ error: "Invalid guide ID" });
      }

      if (!spotName || typeof spotName !== "string") {
        return res.status(400).json({ error: "spotName is required" });
      }

      if (typeof userDistance !== "number" || userDistance < 0) {
        return res.status(400).json({ error: "Valid userDistance is required" });
      }

      const comment = await generateProximityComment(guideId as GuideId, {
        spotName,
        spotType: spotType || "attraction",
        spotDescription: spotDescription || spotName,
        userDistance,
        spotsOnRoute: Array.isArray(spotsOnRoute) ? spotsOnRoute : [],
      });

      return res.json({ comment });
    } catch (err: any) {
      console.error("Proximity chat error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to generate commentary" });
    }
  });

  app.post("/api/voice/token", async (_req: Request, res: Response) => {
    try {
      const { token, expiresAt } = await mintVoiceToken();
      return res.json({ token, expiresAt });
    } catch (err: any) {
      console.error("Voice token error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to create voice session" });
    }
  });

  app.get("/api/spots/:spotId/posts", async (req: Request, res: Response) => {
    try {
      const { spotId } = req.params;
      const result = await pool.query(
        `SELECT id, spot_id, image_url, caption, author_name, is_owner, media_type, created_at
         FROM spot_posts WHERE spot_id = $1
         ORDER BY is_owner DESC, created_at DESC`,
        [spotId]
      );
      return res.json(result.rows);
    } catch (err: any) {
      console.error("Get posts error:", err.message);
      return res.status(500).json({ error: "Failed to fetch posts" });
    }
  });

  app.post("/api/spots/:spotId/posts", upload.single("media"), async (req: Request, res: Response) => {
    try {
      const { spotId } = req.params;
      const { caption, authorName, isOwner } = req.body;
      const file = req.file;

      if (!file) {
        return res.status(400).json({ error: "Media file is required" });
      }

      const mediaType = file.mimetype.startsWith("video/") ? "video" : "photo";
      const imageUrl = `/uploads/${file.filename}`;

      const result = await pool.query(
        `INSERT INTO spot_posts (spot_id, image_url, caption, author_name, is_owner, media_type)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [spotId, imageUrl, caption || null, authorName || "Visitor", isOwner === "true", mediaType]
      );

      return res.json(result.rows[0]);
    } catch (err: any) {
      console.error("Create post error:", err.message);
      return res.status(500).json({ error: "Failed to create post" });
    }
  });

  app.delete("/api/spots/posts/:postId", async (req: Request, res: Response) => {
    try {
      const { postId } = req.params;
      const result = await pool.query(
        `DELETE FROM spot_posts WHERE id = $1 RETURNING image_url`,
        [postId]
      );
      if (result.rows.length > 0) {
        const filename = path.basename(result.rows[0].image_url);
        const filePath = path.resolve(uploadsDir, filename);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
      return res.json({ success: true });
    } catch (err: any) {
      console.error("Delete post error:", err.message);
      return res.status(500).json({ error: "Failed to delete post" });
    }
  });

  app.post("/api/itinerary/generate", async (req: Request, res: Response) => {
    try {
      const { preferences } = req.body;

      if (!preferences || typeof preferences !== "object") {
        return res.status(400).json({ error: "preferences object is required" });
      }

      const { days, interests, pace } = preferences as ItineraryPreferences;

      if (!days || typeof days !== "number" || days < 1 || days > 7) {
        return res.status(400).json({ error: "days must be between 1 and 7" });
      }

      if (!Array.isArray(interests)) {
        return res.status(400).json({ error: "interests must be an array" });
      }

      if (!["relaxed", "moderate", "active"].includes(pace)) {
        return res.status(400).json({ error: "pace must be relaxed, moderate, or active" });
      }

      const { spots } = await import("../constants/spots");
      const availableSpots = spots.map((s) => ({
        id: s.id,
        name: s.name,
        type: s.type,
        description: s.description,
      }));

      const items = await generateItinerary({ days, interests, pace }, availableSpots);
      return res.json({ items });
    } catch (err: any) {
      console.error("Itinerary generation error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to generate itinerary" });
    }
  });

  app.get("/api/businesses", async (req: Request, res: Response) => {
    try {
      const { category } = req.query;
      let query = `SELECT id, name, category, description, address, latitude, longitude, website, phone, subscription_tier, created_at FROM partner_businesses WHERE is_active = true`;
      const params: any[] = [];
      if (category && typeof category === "string") {
        params.push(category);
        query += ` AND category = $${params.length}`;
      }
      query += ` ORDER BY subscription_tier DESC, name ASC`;
      const result = await pool.query(query, params);
      return res.json(result.rows);
    } catch (err: any) {
      console.error("Get businesses error:", err.message);
      return res.status(500).json({ error: "Failed to fetch businesses" });
    }
  });

  app.get("/api/admin/businesses", async (_req: Request, res: Response) => {
    try {
      const result = await pool.query(
        `SELECT * FROM partner_businesses ORDER BY created_at DESC`
      );
      return res.json(result.rows);
    } catch (err: any) {
      console.error("Admin get businesses error:", err.message);
      return res.status(500).json({ error: "Failed to fetch businesses" });
    }
  });

  app.post("/api/admin/businesses", async (req: Request, res: Response) => {
    try {
      const { name, category, description, address, latitude, longitude, website, phone, is_active, subscription_tier } = req.body;
      if (!name || !category) {
        return res.status(400).json({ error: "name and category are required" });
      }
      const validCategories = ["food", "fishing", "diving", "snorkel", "tours", "shopping", "surf", "other"];
      if (!validCategories.includes(category)) {
        return res.status(400).json({ error: `Invalid category. Must be one of: ${validCategories.join(", ")}` });
      }
      const result = await pool.query(
        `INSERT INTO partner_businesses (name, category, description, address, latitude, longitude, website, phone, is_active, subscription_tier)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [name, category, description || null, address || null, latitude || null, longitude || null, website || null, phone || null, is_active !== false, subscription_tier || "basic"]
      );
      return res.status(201).json(result.rows[0]);
    } catch (err: any) {
      console.error("Admin create business error:", err.message);
      return res.status(500).json({ error: "Failed to create business" });
    }
  });

  app.put("/api/admin/businesses/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { name, category, description, address, latitude, longitude, website, phone, is_active, subscription_tier } = req.body;
      if (category) {
        const validCategories = ["food", "fishing", "diving", "snorkel", "tours", "shopping", "surf", "other"];
        if (!validCategories.includes(category)) {
          return res.status(400).json({ error: `Invalid category. Must be one of: ${validCategories.join(", ")}` });
        }
      }
      const result = await pool.query(
        `UPDATE partner_businesses SET
          name = COALESCE($1, name),
          category = COALESCE($2, category),
          description = COALESCE($3, description),
          address = COALESCE($4, address),
          latitude = COALESCE($5, latitude),
          longitude = COALESCE($6, longitude),
          website = COALESCE($7, website),
          phone = COALESCE($8, phone),
          is_active = COALESCE($9, is_active),
          subscription_tier = COALESCE($10, subscription_tier)
        WHERE id = $11
        RETURNING *`,
        [name || null, category || null, description || null, address || null, latitude || null, longitude || null, website || null, phone || null, is_active ?? null, subscription_tier || null, id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Business not found" });
      }
      return res.json(result.rows[0]);
    } catch (err: any) {
      console.error("Admin update business error:", err.message);
      return res.status(500).json({ error: "Failed to update business" });
    }
  });

  app.delete("/api/admin/businesses/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `DELETE FROM partner_businesses WHERE id = $1 RETURNING id`,
        [id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Business not found" });
      }
      return res.json({ success: true });
    } catch (err: any) {
      console.error("Admin delete business error:", err.message);
      return res.status(500).json({ error: "Failed to delete business" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}

import express, { Request, Response } from "express";
import mongoose from "mongoose";
import cors from "cors";
import morgan from "morgan";
import dotenv from "dotenv";
import path from "path";
import compression from "compression";

dotenv.config();

const app = express();

// Middleware
app.use(compression());
app.use(
  express.json({
    limit: "10mb",
    verify: (req: any, res, buf) => {
      req.rawBody = buf.toString();
    },
  }),
);
app.use(express.urlencoded({ limit: "10mb", extended: true }));
app.use(cors());
app.use(morgan("dev"));

// Route Imports
import authRoutes from "./routes/authRoutes";
import inventoryRoutes from "./routes/inventoryRoutes";
import transactionRoutes from "./routes/transactionRoutes";
import attendanceRoutes from "./routes/attendanceRoutes";
import staffRoutes from "./routes/staffRoutes";
import dashboardRoutes from "./routes/dashboardRoutes";
import subscriptionRoutes from "./routes/subscriptionRoutes";
import customerRoutes from "./routes/customerRoutes";
import supportRoutes from "./routes/supportRoutes";
import masterProductRoutes from "./routes/masterProductRoutes";
import analyticsRoutes from "./routes/analyticsRoutes";
import catalogRoutes from "./routes/catalogRoutes";
import purchaseRoutes from "./routes/purchaseRoutes";
import gstRoutes from "./routes/gstRoutes";
import aiRoutes from "./routes/aiRoutes";
import orderRoutes from "./routes/orderRoutes";
import paymentGatewayRoutes from "./routes/paymentGatewayRoutes";
import whatsappRoutes from "./routes/whatsappRoutes";
import { startWhatsAppReminderScheduler } from "./jobs/whatsappReminderJob";

// Use API Routes
app.use("/api/auth", authRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/subscription", subscriptionRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/master-products", masterProductRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/purchases", purchaseRoutes);
app.use("/api/reports", gstRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/catalog/orders", orderRoutes);
app.use("/api/catalog/payment", paymentGatewayRoutes);
app.use("/api/catalog", catalogRoutes);
app.use("/api/settings/payment-gateway", paymentGatewayRoutes);
app.use("/api/whatsapp", whatsappRoutes);

// Keep-Alive & Health Check
app.get("/api/health", (req: Request, res: Response) => {
  res.status(200).json({ status: "up", timestamp: new Date() });
});

// Production: Serve Static Files
if (process.env.NODE_ENV === "production") {
  // When running from backend/dist, we need to go up two directory levels
  const frontendPath = path.join(__dirname, "../../frontend/dist");
  app.use(express.static(frontendPath));

  app.get(/.*/, (req: Request, res: Response) => {
    res.sendFile(path.join(frontendPath, "index.html"));
  });
} else {
  app.get("/", (req: Request, res: Response) => {
    res.send("BillScale API is running (Development Mode)...");
  });
}

// Database Connection
const PORT = process.env.PORT || 5000;
const MONGO_URI =
  process.env.MONGO_URI || "mongodb://localhost:27017/billscale";

mongoose
  .connect(MONGO_URI, {
    maxPoolSize: 20,
    minPoolSize: 5,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  })
  .then(() => {
    console.log("MongoDB connected...");
    if (process.env.NODE_ENV !== "test") {
      startWhatsAppReminderScheduler();
      app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    }
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
  });

export default app;

/**
 * Solian Wolves — Paystack + Shopify Backend
 * USD Locked | Automatic Capture | Custom Checkout
 */

import express from "express";
import fetch from "node-fetch";
import crypto from "crypto";

const app = express();
app.use(express.json());

// =======================
// ENVIRONMENT VARIABLES
// =======================
const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET;
const SHOPIFY_TOKEN = process.env.SHOPIFY_TOKEN;
const SHOPIFY_STORE = process.env.SHOPIFY_STORE; // e.g. solianwolves.myshopify.com
const PORT = process.env.PORT || 3000;

// =======================
// HEALTH CHECK (Render)
// =======================
app.get("/", (req, res) => {
  res.send("?? Solian Wolves backend is live.");
});

// =======================
// INIT PAYMENT (USD LOCKED)
// =======================
app.post("/init-payment", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: "Email is required" });
    }

    const response = await fetch(
      "https://api.paystack.co/transaction/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${PAYSTACK_SECRET}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          amount: 49900, // $499 * 100
          currency: "USD", // ?? LOCKED
          metadata: {
            brand: "Solian Wolves",
            product: "Conversion & Revenue Audit",
            delivery: "digital",
          },
        }),
      }
    );

    const data = await response.json();

    if (!data.status) {
      return res.status(500).json({ error: "Paystack init failed" });
    }

    res.json({ authorization_url: data.data.authorization_url });
  } catch (err) {
    console.error("Init payment error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// =======================
// PAYSTACK WEBHOOK
// =======================
app.post("/paystack-webhook", async (req, res) => {
  const signature = req.headers["x-paystack-signature"];

  const hash = crypto
    .createHmac("sha512", PAYSTACK_SECRET)
    .update(JSON.stringify(req.body))
    .digest("hex");

  if (hash !== signature) {
    return res.sendStatus(401);
  }

  const event = req.body;

  if (event.event === "charge.success") {
    const data = event.data;

    // HARD CHECKS (do not skip)
    if (
      data.currency !== "USD" ||
      data.amount !== 49900 ||
      data.status !== "success"
    ) {
      return res.sendStatus(200);
    }

    const customerEmail = data.customer.email;

    try {
      // CREATE SHOPIFY ORDER
      await fetch(
        `https://${SHOPIFY_STORE}/admin/api/2023-10/orders.json`,
        {
          method: "POST",
          headers: {
            "X-Shopify-Access-Token": SHOPIFY_TOKEN,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            order: {
              email: customerEmail,
              financial_status: "paid",
              currency: "USD",
              line_items: [
                {
                  title: "Solian Wolves — Conversion & Revenue Audit",
                  price: "499.00",
                  quantity: 1,
                },
              ],
              tags: ["solian-wolves", "paystack", "audit", "usd"],
            },
          }),
        }
      );
    } catch (err) {
      console.error("Shopify order error:", err);
    }
  }

  res.sendStatus(200);
});

// =======================
// START SERVER
// =======================
app.listen(PORT, () => {
  console.log(`?? Solian Wolves backend running on port ${PORT}`);
});
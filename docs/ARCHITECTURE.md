# Architecture and source tour

The customer marketplace, individual shop websites, shop dashboard and platform admin share a React application. Express owns authentication, merchant ownership checks, catalogue queries and order transitions. MongoDB stores users, shops, products, inventory and orders. In production Express also serves the built frontend.

## Trace a search for sugar

1. The [marketplace page](../frontend/src/pages/Home.jsx) builds a request to `GET /api/market/products` using the search text, shopping area, sort and page.
2. The [market route](../backend/routes/marketProducts.js) limits eligible shops by status and geographic radius. It matches the catalogue, projects available stock and returns a sorted page of product listings with shop information.
3. The [market utilities](../frontend/src/market/marketUtils.js) calculate straight-line display distances and identify comparable listings. **Compare prices** brings together matching products from different shops.
4. The [product detail page](../frontend/src/pages/ProductDetail.jsx) opens the selected listing. A delivery quote, when configured, calculates a road distance separately.

## Trace a stock edit

The [merchant products screen](../frontend/src/pages/ShopDashboard/ProductsTab.jsx) sends the new quantity and stock revision to `PUT /api/products/:id/stock-quantity`. The [inventory route](../backend/routes/inventoryRoutes.js) verifies ownership. The [inventory service](../backend/website/inventory.js) updates stock and checks the revision. Later catalogue and product-detail reads use the updated availability.

## Other places to inspect

| Concern | Source | Responsibility |
| --- | --- | --- |
| Navigation and roles | [React routes](../frontend/src/App.jsx), [server](../backend/server.js) | Route entry points, API registration and session checks |
| Shopping assistant | [UI](../frontend/src/shopping/ShoppingAssistant.jsx), [intent](../backend/shopping/intent.js), [catalogue](../backend/shopping/catalog.js) | Parse a request and retrieve actual prices and quantities |
| Private business assistant | [merchant UI](../frontend/src/pages/ShopDashboard/BusinessAssistant.jsx), [business routes](../backend/routes/businessRoutes.js) | Answer questions about the signed-in shop |
| Local commerce | [delivery rules](../backend/commerce/rules.js), [order service](../backend/commerce/service.js), [gateway](../backend/commerce/razorpay.js) | Validate delivery, group orders by shop and reconcile test payments |
| Platform administration | [dashboard](../frontend/src/pages/admin/AdminDashboard.jsx), [admin routes](../backend/routes/adminRoutes.js) | Shop approvals, platform activity and administrative controls |
| Photo studio | [image providers](../backend/photos/ai.js), [photo routes](../backend/routes/photoRoutes.js) | Authenticate the merchant and call the configured editing service |
| Reproducible demo | [seed script](../backend/scripts/seed-recruiter-demo.js), [location helper](../frontend/public/recruiter-demo.html) | Create fictional accounts and listings and reproduce the same search area |


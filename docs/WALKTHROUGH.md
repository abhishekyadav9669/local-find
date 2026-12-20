# A three-minute LocalFind walkthrough

Start with the [seeded local setup](SETUP.md). For the quickest handover between roles, use separate browser profiles or sign out before switching accounts.

| Time | Role and clicks | Expected result |
| --- | --- | --- |
| 0:00–0:40 | **Customer** · Open `/recruiter-demo.html` → **Use fictional demo location** → **Compare sugar prices** → **Compare prices** on a result | Value Basket lists 1 kg for ₹46. Campus Corner lists it for ₹52 but is closer. The ₹49 listing is from a store with online delivery disabled. |
| 0:40–1:15 | **Customer** · Sign in at `/login`. Open `/ai-shopping`, ask **1 kg sugar within 3 km**, sort by **Lowest price**, select the ₹46 listing → **Add selected items to bag** → open the bag | One pack from Value Basket appears with a ₹46 subtotal. Under `/orders`, the two existing orders are sample history. |
| 1:15–2:05 | **Shopkeeper** · Sign in with the Campus Corner account. Under `/dashboard` → **Products & stock**, find **White Granulated Sugar (Chini)**. Choose **Update stock**, set **New available quantity** to **4** and save. Open **Business assistant** → **Low stock** | Inventory shows 4 units. The assistant returns the sugar pack with **4 left**. |
| 2:05–2:25 | **Customer** · Reopen or refresh the Campus Corner sugar product from the search results | The public detail page shows **4 available**. Check the shop name to distinguish it from the other two sugar listings. |
| 2:25–3:00 | **Admin** · Sign in at `/admin/login` → **Overview** → **Shops** | The overview shows 3 active shops, 2 recorded orders and ₹52 delivered product value. The directory identifies the individual shops. |

The ₹52 figure comes from the delivered fixture order. It is a product total, not a platform fee or a payment settlement. [See the screens](gallery/README.md).


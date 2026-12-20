# LocalFind

LocalFind helps customers compare the price and availability of a product at nearby shops. The shopkeeper manages the catalogue behind each listing.

**[Open screenshot gallery →](docs/gallery/README.md)** · [Three-minute walkthrough](docs/WALKTHROUGH.md) · [Run locally](docs/SETUP.md)

## Why I built LocalFind

Buying something as simple as **1 kg of sugar** can mean calling several shops or walking to one that has run out. I wanted customers to see their options before leaving home, and independent shopkeepers to have a storefront they could maintain themselves.

In the fictional Ahmedabad demo, Campus Corner Grocery is the closest listing at about **220 m** and charges **₹52**. Value Basket Grocery sells the same brand and pack for **₹46** about **940 m** away. Search for sugar, sort by price and open **Compare prices** to see the trade-off. The distances on these listings are straight-line estimates. A delivery quote uses a separate road-distance check.

![Three local listings for the same pack of sugar](docs/gallery/images/02-compare.jpg)

## One update, two views

The shopkeeper changes the sugar stock from **8 to 4** under **Products & stock**. The private business assistant then lists it under low stock. A customer opening that product sees **4 available**.

| Shopkeeper inventory | Customer product page |
| --- | --- |
| ![Updated stock in the shop dashboard](docs/gallery/images/05-inventory.jpg) | ![The customer sees the updated quantity](docs/gallery/images/07-product.jpg) |

## Explore by role

| Role | Try this | What it shows |
| --- | --- | --- |
| Customer | Ask for “1 kg sugar within 3 km”, choose a result and open the bag | Nearby matches come from actual shop listings, with a price and pack size |
| Shopkeeper | Update stock and ask the business assistant for low-stock items | One shop's inventory drives both public availability and private reporting |
| Admin | Open **Overview** and **Shops** | Platform-wide shop status and order activity, with access separate from the merchant dashboard |

![Admin overview with three fictional shops and two sample orders](docs/gallery/images/08-admin.jpg)

## Engineering behind the demo

I connected a React storefront and role-specific dashboards to an Express API and MongoDB. Nearby search combines a geographic shop filter with catalogue matching. Inventory updates use a revision check so a stale edit can be detected. The shopping assistant uses the catalogue for prices and availability, including when no external AI key is configured.

```mermaid
flowchart LR
  Customer[Customer marketplace] --> API[Express API]
  Shop[Shop dashboard] --> API
  Admin[Admin workspace] --> API
  API --> DB[(MongoDB)]
  API --> Providers[Optional maps, payment and AI services]
```

[Architecture and source tour](docs/ARCHITECTURE.md) · [Setup and demo accounts](docs/SETUP.md) · [Test results and limitations](docs/VERIFICATION.md)

The local walkthrough runs without paid API keys. External road routing, payment capture and live image generation need separate provider configuration. The gallery uses fictional shops and local demo accounts.


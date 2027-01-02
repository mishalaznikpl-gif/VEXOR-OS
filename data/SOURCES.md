# Poland price observations · PLN

The separate data/pl.json database is derived from **Open Prices by Open Food Facts** (https://prices.openfoodfacts.org/), including product information from **Open Food Facts** (https://world.openfoodfacts.org/) and shop locations © **OpenStreetMap contributors** (https://www.openstreetmap.org/copyright). This derived database is available in full in this package under the Open Database License (ODbL) 1.0: https://opendatacommons.org/licenses/odbl/1-0/. The license applies to the data, not to unrelated application resources.

API docs: https://prices.openfoodfacts.org/api/docs
Data guide: https://openfoodfacts.github.io/open-prices/guides/data/
The public record with numeric id N is available at https://prices.openfoodfacts.org/api/v1/prices/N .

Snapshot as of 2026-12-26. Collection: Poland, PLN, observations since 2026-09-28, sorted by -date,-id. No users, receipts, comments or image files are included. Transformation: js/open-prices.js. Keep ordinary single-unit packaged retail entries matched to a product code and a named Polish location, with a price greater than zero; exclude discounted, duplicate and unmatchable rows as identified in the data. Keep the latest accepted record per code and location. A branch key is a location identifier, not a chain-wide guarantee. This is a sample of observations, not the complete inventory of any chain. Neither the chains nor Open Prices endorse the app.

Dates are calendar days in Europe/Warsaw. An observation can have the date of the receipt, not the upload date. The rolling period includes the selected number of calendar days including today. Older data is excluded even offline. On opening the cart the browser refreshes a PL sample (up to 100 newest source records if no codes); lookup by specific code and cart refresh query matching prices by code, up to 100 records per group of up to 20 codes. Results can be truncated. The latest accepted observation per branch is used. Calculations may reuse a query within 5 minutes. Refresh bypasses the app's query timer. Some deployments impose CORS, network or rate limits. Dates, sources and offer coverage must be checked. There is no live inventory, automatic sale eligibility or checkout-price promise.

Included rows (latest per code per branch): 357; distinct product codes: 345.
 
## ATB online · 4.2.0

UAH, офіційний каталог АТБ, міський розділ Нововолинська. Джерело в data/atb.json для кожного запису: https://www.atbmarket.com + path. Категорія: https://www.atbmarket.com/novovolynsk/catalog/ + page. observedAt — час отримання сторінки UTC, cents — копійки, unit — одиниця продажу. Не імпортувати як дані кас окремих філій. Подробиці: RELEASE_420.md.

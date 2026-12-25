# Price import
JSON array, each record: product (exact catalog name), unit (exact unit), store, price (number), currency (PLN), available (boolean), source (HTTP(S) URL), observedAt (ISO timestamp). Empty template is intentional. No live retailer API is configured. Import is session-only. Prices are compared by exact name and unit, no conversions or stock verification.

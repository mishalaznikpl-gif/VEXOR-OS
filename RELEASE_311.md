# VEXOR OS 3.11.0
- Update center checks same-origin version.json without cached fallback. Future releases must increment build, version and service-worker cache key.
- GPS retries with lower accuracy after timeout/unavailability; permission denial is explained. Global Photon search removes location bias; explicit search can fall back to Nominatim. No automatic Nominatim autocomplete.
- Ukraine DEMO: 42 synthetic offers, 7 product names, 6 brands, UAH. Not live prices; no invented store coordinates. Existing Poland Open Prices preserved.
- Existing basket and local storage keys preserved. No migration or deletion of user data.
- Static syntax and cache path checks passed. Live browser, GPS in Ukraine, remote APIs and future-release update transition require deployment testing. Public transport costs remain user-entered estimates. Ukraine live prices and full international currency support are not implemented.

# Dataset Sources, Licences & Reproduction Instructions

All raw datasets are git-ignored inside `backend/datasets/` to keep the repository lightweight.

| Model | Dataset Name | Upstream Source / Link | Licence | Actual Counts Used | Known Limitations |
|---|---|---|---|---|---|
| **Crop Recommendation** | Crop Recommendation Dataset | Kaggle: `atharvaingle/crop-recommendation-dataset` ([link](https://www.kaggle.com/datasets/atharvaingle/crop-recommendation-dataset)) | CC0 / Public Domain | `2,200` rows, `22` crops (`100` rows each), `7` numeric soil/climate features, `0` missing values | Aggregated national NPK ranges; lacks Chhattisgarh block-level soil variation and irrigation type |
| **Crop Disease Detection (CNN)** | PlantVillage Color Leaf Subset | GitHub: `spMohanty/PlantVillage-Dataset` (`raw/color`) / Kaggle `vipoooool/new-plant-diseases-dataset` | CC0 / CC-BY-SA-3.0 upstream repo | `1,200` color RGB images (`10` Corn, Potato, Tomato classes × `120`/class in local laptop mode; `54,306` across `38` classes in full repo) | Lab-photographed leaves on uniform gray/black backgrounds; outdoor field shadows or mixed pests degrade confidence |
| **Field Robustness (Optional)** | Real Field Leaf Photos | User-provided directory `backend/datasets/field_test/<class>/` | N/A | **Not provided (`NOT_PROVIDED`)** during benchmark | Separate evaluation supported automatically if real field images are added |
| **Crop Yield Prediction** | India Agriculture Crop Production + NASA POWER Agroclimatology | OGD India (`data.gov.in` via `Premkumar282/india-crop-production-analysis-ml-python`) + NASA POWER Monthly API (`T2M`, `PRECTOTCORR`) | Open Government Data India + NASA Public Domain (POWER) | `345,407` all-India rows; `15,285` CG raw rows (`2000-01`–`2019-20`); `14,088` cleaned weight-unit (`Tonnes`) rows across `28` CG districts and `39` crops | Weather grid is `~0.5°` district-centroid average; omits farm-level seed variety, irrigation schedule, and pest outbreaks |
| **Smart Equipment Recommender** | Live Kisan Sangwari Catalog + Editable Rule Configs | Repository files: [src/lib/machineSeed.js](../src/lib/machineSeed.js), [equipment_rules.json](../backend/app/data/equipment_rules.json), [equipment_purchase_prices.json](../backend/app/data/equipment_purchase_prices.json) | Project MIT | `16` real catalog machines | **Rule-based scoring, not a trained ML model**; purchase prices are **illustrative** market benchmarks |
| **AI Assistant RAG** | Curated Markdown Knowledge Base | [backend/app/data/kb/](../backend/app/data/kb/) (`crop_practices_cg.md`, `disease_management_basics.md`, `equipment_usage_rental.md`, `chhattisgarh_schemes_kvk.md`) | Project MIT | `4` markdown files chunked into TF-IDF vectors | Small curated scope; assistant refuses unsupported topics (`NO_KB_MATCH`) instead of guessing |

---

## How to Re-Download Datasets Locally

1. **Crop Recommendation**:
   Run `python backend/training/train_crop_model.py` (automatically downloads if missing, or place `Crop_recommendation.csv` in `backend/datasets/crop_recommendation/`).
2. **Crop Disease Detection**:
   Run `python backend/training/train_disease_model.py --download --max-per-class 120` (fetches public PlantVillage color subset via GitHub Contents API without a Kaggle key; or extract Kaggle `vipoooool/new-plant-diseases-dataset` into `backend/datasets/plant_disease/train/` & `valid/`).
3. **Crop Yield Prediction**:
   Run `python backend/training/train_yield_model.py --download` (downloads `India Agriculture Crop Production.csv` and fetches `2000–2020` monthly NASA POWER agroclimatology weather for all 28 Chhattisgarh districts into `backend/datasets/crop_yield/cg_district_weather_2000_2020.csv`).

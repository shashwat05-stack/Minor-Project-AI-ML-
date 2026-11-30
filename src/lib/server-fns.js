import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const SEEDED = {
  Paddy: {
    disease: "Bacterial leaf blight (झुलसा रोग)",
    severity: "medium",
    confidence: 0.86,
    dosage: "Urea 25 kg/acre • Potash 10 kg/acre • apply 2 days after irrigation",
    remedy: "Drain the field for a day, then spray copper oxychloride 500 g in 200 L water per acre.",
    chemical: "Copper oxychloride 50% WP (registered for paddy)",
    organic: "Neem oil 3 ml/litre + cow urine spray in the evening, repeat after 7 days.",
    safety: "Wear gloves and a mask. Waiting period 7 days before harvest.",
  },
  Millet: {
    disease: "Kodo blast (ब्लास्ट रोग)",
    severity: "low",
    confidence: 0.79,
    dosage: "Compost 200 kg/acre • no urea top dressing until the leaf dries",
    remedy: "Remove infected panicles, keep spacing open, spray Trichoderma 5 g/litre.",
    chemical: "Tricyclazole 75% WP only if spread continues",
    organic: "Trichoderma viride soil drench + neem cake 40 kg/acre.",
    safety: "Do not spray within 10 days of harvest.",
  },
  Maize: {
    disease: "Fall armyworm (फॉल आर्मीवर्म)",
    severity: "high",
    confidence: 0.91,
    dosage: "Urea 30 kg/acre after the first weeding • zinc sulphate 5 kg/acre",
    remedy: "Hand-pick larvae in the whorl, apply sand + lime in the funnel, spray in the evening.",
    chemical: "Chlorantraniliprole 18.5% SC 60 ml/acre (registered for maize)",
    organic: "Bt formulation 2 g/litre + pheromone traps 5 per acre.",
    safety: "Wear full sleeves and a mask. Waiting period 10 days.",
  },
  Vegetables: {
    disease: "Leaf spot with aphid attack (पत्ती धब्बा)",
    severity: "medium",
    confidence: 0.83,
    dosage: "Vermicompost 100 kg/acre • potash 8 kg/acre • avoid fresh urea",
    remedy: "Remove spotted leaves, spray neem oil in the evening, keep the bed weeded.",
    chemical: "Mancozeb 75% WP 500 g/acre if spots spread",
    organic: "Neem oil 3 ml/litre + garlic extract, repeat every 6 days.",
    safety: "Waiting period 5 days for leafy vegetables.",
  },
};

export const diagnoseCrop = createServerFn({ method: "POST" })
  .validator(
    z.object({
      file_uri: z.string().max(600).optional(),
      crop: z.enum(["Paddy", "Millet", "Maize", "Vegetables"]),
      acres: z.enum(["1", "2", "5"]),
    })
  )
  .handler(async ({ data }) => {
    // Standalone mode returns seeded diagnosis; wire GEMINI_API_KEY from .dev.vars for live AI.
    return {
      ...SEEDED[data.crop],
      crop: data.crop,
      acres: data.acres,
      simulated: true,
    };
  });

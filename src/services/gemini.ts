import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface KeywordData {
  query: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface ClassifiedKeyword extends KeywordData {
  category: string;
  intent: "Informational" | "Transactional" | "Navigational" | "Commercial";
  language: "Portuguese" | "Spanish" | "Other";
  seoCategory?: "Core" | "Opportunity" | "Growth" | "Long-tail";
}

export async function classifyKeywords(keywords: KeywordData[]): Promise<ClassifiedKeyword[]> {
  if (keywords.length === 0) return [];

  // Batch keywords to avoid token limits, but for this tool we'll process a reasonable chunk
  const batchSize = 50;
  const results: ClassifiedKeyword[] = [];

  for (let i = 0; i < keywords.length; i += batchSize) {
    const batch = keywords.slice(i, i + batchSize);
    const prompt = `Classify the following SEO keywords for a video editing software (Filmora) in Portuguese and Spanish markets. 
    For each keyword, provide:
    1. Category (e.g., Video Editing, Screen Recording, AI Tools, Download/Install, Tutorials, Brand, Competitor)
    2. Intent (Informational, Transactional, Navigational, Commercial)
    3. Language (Portuguese, Spanish)

    Keywords:
    ${batch.map(k => k.query).join("\n")}
    `;

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                query: { type: Type.STRING },
                category: { type: Type.STRING },
                intent: { type: Type.STRING, enum: ["Informational", "Transactional", "Navigational", "Commercial"] },
                language: { type: Type.STRING, enum: ["Portuguese", "Spanish", "Other"] }
              },
              required: ["query", "category", "intent", "language"]
            }
          }
        }
      });

      const classifiedBatch = JSON.parse(response.text || "[]");
      
      batch.forEach(original => {
        const classified = classifiedBatch.find((c: any) => c.query.toLowerCase() === original.query.toLowerCase());
        results.push({
          ...original,
          category: classified?.category || "Uncategorized",
          intent: classified?.intent || "Informational",
          language: classified?.language || "Other"
        });
      });
    } catch (error) {
      console.error("Error classifying keywords:", error);
      // Fallback for failed batch
      batch.forEach(original => {
        results.push({
          ...original,
          category: "Error",
          intent: "Informational",
          language: "Other"
        });
      });
    }
  }

  return results;
}

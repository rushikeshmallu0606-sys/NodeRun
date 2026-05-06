import { GoogleGenAI, Type } from "@google/genai";
import { NewsArticle } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const cache: Record<string, { data: NewsArticle[], timestamp: number }> = {};
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

export function isCached(category: NewsArticle['category']): boolean {
  const now = Date.now();
  return !!(cache[category] && (now - cache[category].timestamp) < CACHE_TTL);
}

export async function fetchNews(category: NewsArticle['category']): Promise<NewsArticle[]> {
  const now = Date.now();
  if (cache[category] && (now - cache[category].timestamp) < CACHE_TTL) {
    return cache[category].data;
  }

  const queryMap: Record<string, string> = {
    'cricket': 'latest cricket news and scores today',
    'current-affairs': 'latest current affairs news today',
    'geopolitics': 'latest geopolitics news and global events today',
    'nse': 'latest NSE (National Stock Exchange) India news and market updates today',
    'indian-stock-market': 'detailed analysis of Indian Stock Market, BSE Sensex, and Nifty 50 trends',
    'upsc': '9 questions from previous years UPSC (Union Public Service Commission) exams with brief answers'
  };

  const isUPSC = category === 'upsc';
  const articleCount = isUPSC ? 9 : 5;

  const prompt = isUPSC 
    ? `Generate 9 questions from previous years UPSC (Union Public Service Commission) exams. 
       For each question provide:
       - title: The question itself
       - summary: A brief 2-sentence explanatory answer
       - source: "UPSC Previous Year"
       - url: "https://www.upsc.gov.in"
       - publishedAt: "Historical Archive"
       Format as a JSON array of objects.`
    : `Fetch the most recent and relevant news articles for ${queryMap[category]}. 
       Provide exactly ${articleCount} articles. For each article, include the title, a brief 2-sentence summary, the source name, the URL, and the approximate publication time.
       Format the output as a JSON array of objects.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              source: { type: Type.STRING },
              url: { type: Type.STRING },
              publishedAt: { type: Type.STRING },
            },
            required: ["title", "summary", "source", "url", "publishedAt"],
          },
        },
      },
    });

    const articles = JSON.parse(response.text || "[]") as any[];
    const result = articles.map(a => ({
      ...a,
      category
    }));
    
    // Update cache
    cache[category] = { data: result, timestamp: Date.now() };
    
    return result;
  } catch (error) {
    console.error(`Error fetching news for ${category}:`, error);
    return [];
  }
}

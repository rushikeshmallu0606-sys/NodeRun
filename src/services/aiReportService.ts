import { GoogleGenAI } from "@google/genai";
import { Report, Task, Transaction, FoodLog, WaterLog, Note } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export const AIReportService = {
  generateWeeklyReport: async (
    userId: string,
    range: { start: Date; end: Date },
    data: {
      tasks: Task[];
      transactions: Transaction[];
      health: { food: FoodLog[]; water: WaterLog[] };
      ideas: Note[];
    }
  ): Promise<Partial<Report>> => {
    const prompt = `
      You are an elite productivity and life coach. Analyze this user's data for the past week (${range.start.toLocaleDateString()} to ${range.end.toLocaleDateString()}) and generate a comprehensive "Operational Intel & Strategic Improvement" report.

      USER DATA:
      Tasks: ${JSON.stringify(data.tasks.map(t => ({ title: t.title, completed: t.completed, priority: t.priority })))}
      Transactions: ${JSON.stringify(data.transactions.map(t => ({ amount: t.amount, type: t.type, category: t.category })))}
      Health: ${data.health.food.length} meals tracked, ${data.health.water.length} hydration logs.
      Ideas/Knowledge: ${JSON.stringify(data.ideas.map(i => i.content))}

      REQUIRED OUTPUT FORMAT (JSON ONLY):
      {
        "summary": "Overall vibe of the week",
        "workDone": "Summary of achievements and bottlenecks",
        "healthSummary": "Assessment of nutrition and hydration trends",
        "knowledgeGained": "Synthesis of the ideas and information processed",
        "ideasSummary": "Potential of new concepts recorded",
        "financialAdvice": "DETAILED suggestions for improving saving and spending. Be specific based on categories.",
        "metrics": {
          "tasksCompleted": number,
          "totalSavings": number (income - expense),
          "healthScore": number (0-100)
        }
      }
    `;

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        }
      });

      const result = JSON.parse(response.text || '{}');
      return {
        ...result,
        startDate: range.start.toISOString().split('T')[0],
        endDate: range.end.toISOString().split('T')[0],
        userId,
        createdAt: new Date().toISOString()
      };
    } catch (error) {
      console.error("AI Report Generation Failed:", error);
      throw error;
    }
  }
};

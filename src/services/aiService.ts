import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function generateSubtasks(taskTitle: string, description: string): Promise<string[]> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Given a main task: "${taskTitle}" and description: "${description}", break it down into 3-5 actionable subtasks. 
                 Return ONLY a JSON array of strings.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        }
      }
    });

    return JSON.parse(response.text || "[]");
  } catch (error) {
    console.error("Error generating subtasks:", error);
    return [];
  }
}

export async function enrichIdea(content: string): Promise<{ summary: string; insights: string[]; tags: string[] }> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Analyze this idea concept: "${content}". 
                 Provide a concise summary, 3 key insights/implications, and 3-5 relevant tags.
                 Return ONLY a JSON object.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            insights: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          },
          required: ["summary", "insights", "tags"]
        }
      }
    });

    return JSON.parse(response.text || '{"summary": "", "insights": [], "tags": []}');
  } catch (error) {
    return { summary: "Could not enrich idea", insights: [], tags: [] };
  }
}

export async function generateMorningBriefing(data: { 
  taskCount: number; 
  balance: number; 
  dailyWater: number; 
  dailyCalories: number;
  completedCount: number;
}): Promise<string> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `You are an Elite Operational Commander. Based on the following user data, provide a ONE-SENTENCE, punchy, futuristic briefing for their dashboard. 
                 Keep it professional, slightly tactical, and proactive. 
                 Data: 
                 - Active Tasks: ${data.taskCount}
                 - Tasks Completed: ${data.completedCount}
                 - Monthly Balance: ${data.balance}
                 - Water Intake: ${data.dailyWater}ml
                 - Calories Consumed: ${data.dailyCalories}kcal
                 
                 The briefing should sound like "Status: [observation]. [Actionable advice]." 
                 Example: "Status: Execution speed optimal. Maintain biological hydration levels to sustain performance."`,
      config: {
        responseMimeType: "text/plain"
      }
    });

    return response.text?.trim() || "Status: Synchronization complete. Awaiting user input.";
  } catch (error) {
    console.error("Error generating briefing:", error);
    return "Status: Operational readiness at optimal levels. Synchronization complete.";
  }
}

export async function generateHealthTips(data: {
  dailyWater: number;
  dailyCalories: number;
  gender: 'man' | 'woman';
}): Promise<string[]> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Provide 3 short, actionable health optimization protocols for a ${data.gender}. 
                 Current data for today: ${data.dailyWater}ml water, ${data.dailyCalories}kcal consumed.
                 Target: High-performance biological maintenance.
                 Return them as a simple list. Each tip must be under 15 words.`,
      config: {
        responseMimeType: "text/plain"
      }
    });

    return response.text?.split('\n').filter(line => line.trim()).slice(0, 3).map(line => line.replace(/^[-•\d.]+\s*/, '')) || [];
  } catch (error) {
    console.error("Error generating health tips:", error);
    return ["Maintain optimal hydration.", "Track metabolic input regularly.", "Prioritize circadian alignment."];
  }
}

export async function guessGender(displayName: string, email: string): Promise<'man' | 'woman'> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Based on the display name "${displayName}" or email address "${email}", guess the user's gender. 
                 Return ONLY "man" or "woman". Defaults to "man" if unsure.`,
      config: {
        responseMimeType: "text/plain"
      }
    });

    const result = response.text?.toLowerCase().trim();
    if (result?.includes('woman')) return 'woman';
    return 'man';
  } catch (error) {
    console.error("Error guessing gender:", error);
    return 'man';
  }
}

export async function askAi(query: string, context: any): Promise<string> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `You are NodeRun AI, a tactical digital assistant.
                 User Context Summary: ${JSON.stringify(context)}
                 User Query: "${query}"
                 Provide a concise, tactical, and helpful response. Maximum 2 sentences. 
                 Be proactive and prioritize mission-critical information.`,
      config: {
        responseMimeType: "text/plain"
      }
    });

    return response.text?.trim() || "Operational query failed. Recalibrating...";
  } catch (error) {
    console.error("Error in askAi:", error);
    return "Neural link error. System offline.";
  }
}

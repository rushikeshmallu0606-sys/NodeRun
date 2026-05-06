export type Priority = 'low' | 'medium' | 'high';

export interface Task {
  id?: string;
  title: string;
  description: string;
  priority: Priority;
  points?: number;
  dueDate: string;
  completed: boolean;
  userId: string;
  reminderAt?: string;
  notified?: boolean;
  sharedWith?: string[];
  createdAt: string;
  updatedAt: string;
}

export type TransactionType = 'income' | 'expense';

export interface Transaction {
  id?: string;
  amount: number;
  type: TransactionType;
  category: string;
  date: string;
  description: string;
  userId: string;
}

export interface GroceryItem {
  id?: string;
  name: string;
  quantity?: string;
  bought: boolean;
  userId: string;
}

export interface Note {
  id?: string;
  content: string;
  tags?: string[];
  aiSummary?: string;
  insights?: string[];
  userId: string;
  createdAt: any;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  email: string;
  level?: number;
  xp?: number;
  rank?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface NewsArticle {
  title: string;
  summary: string;
  source: string;
  url: string;
  publishedAt: string;
  category: 'cricket' | 'current-affairs' | 'geopolitics' | 'nse' | 'indian-stock-market' | 'upsc';
}

export interface WaterLog {
  id?: string;
  amount: number;
  timestamp: string;
  userId: string;
}

export interface FoodLog {
  id?: string;
  name: string;
  calories: number;
  timestamp: string;
  userId: string;
}

export interface Bill {
  id?: string;
  name: string;
  amount: number;
  dueDate: string;
  paid: boolean;
  reminder: boolean;
  userId: string;
}

export interface Report {
  id?: string;
  startDate: string;
  endDate: string;
  summary: string;
  workDone: string;
  healthSummary: string;
  knowledgeGained: string;
  ideasSummary: string;
  financialAdvice: string;
  metrics: {
    tasksCompleted: number;
    totalSavings?: number;
    healthScore?: number;
  };
  userId: string;
  createdAt: string;
}

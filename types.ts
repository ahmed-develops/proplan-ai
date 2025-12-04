export enum TaskCategory {
  TECHNOLOGY = 'Technology',
  VENTURE_BUILDING = 'Venture Building',
  HR = 'HR',
  MARKETING = 'Marketing',
  LEGAL = 'Legal',
  FINANCE = 'Finance',
  OTHER = 'Other'
}

export interface TaskInput {
  id: string;
  name: string;
  category: TaskCategory;
  duration: number; // in days
  dependencies: string[]; // IDs of tasks this task depends on
  progress: number; // 0-100
  parentId: string | null; // ID of the parent task
  isExpanded: boolean; // For UI state
  type: 'task' | 'summary'; // 'summary' is a container/group
  startConstraint?: Date; // Manual start date override (Start No Earlier Than)
  wbs?: string; // Optional for input, calculated in schedule
}

export interface ScheduledTask extends TaskInput {
  startDate: Date;
  endDate: Date;
  level: number; // Hierarchy depth for indentation
  visible: boolean; // Based on parent expanded state
  wbs: string; // Work Breakdown Structure number (e.g., "1.2.1")
  hasChildren: boolean;
}

export interface ProjectStats {
  totalTasks: number;
  completedTasks: number;
  overallProgress: number;
  categoryProgress: { name: string; progress: number; count: number }[];
  goLiveDate: Date;
  projectDuration: number;
}
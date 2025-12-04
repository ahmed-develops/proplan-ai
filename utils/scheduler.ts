import { TaskInput, ScheduledTask, TaskCategory, ProjectStats } from '../types';

export const addDays = (date: Date, days: number): Date => {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
};

// Helper to flatten tree for display
const flattenTasks = (
  tasks: TaskInput[], 
  scheduledMap: Map<string, ScheduledTask>,
  parentId: string | null = null, 
  level: number = 0, 
  isVisible: boolean = true,
  wbsPrefix: string = ''
): ScheduledTask[] => {
  const result: ScheduledTask[] = [];
  
  // Find children of current parent
  const children = tasks.filter(t => t.parentId === parentId);
  
  children.forEach((task, index) => {
    const scheduled = scheduledMap.get(task.id);
    if (scheduled) {
      const currentWbs = wbsPrefix ? `${wbsPrefix}.${index + 1}` : `${index + 1}`;

      const taskWithViewData = {
        ...scheduled,
        level,
        visible: isVisible,
        wbs: currentWbs
      };
      result.push(taskWithViewData);
      
      if (task.type === 'summary') {
        const childrenVisible = isVisible && task.isExpanded;
        result.push(...flattenTasks(tasks, scheduledMap, task.id, level + 1, childrenVisible, currentWbs));
      }
    }
  });
  return result;
};

export const calculateSchedule = (tasks: TaskInput[], projectStartDate: Date): ScheduledTask[] => {
  const scheduledTasksMap = new Map<string, ScheduledTask>();
  
  // 1. Initialize all tasks with project start date or their constraint
  tasks.forEach(task => {
    const constraint = task.startConstraint ? new Date(task.startConstraint) : null;
    let initialStart = new Date(projectStartDate);
    
    // If constraint is later than project start, use it
    if (constraint && constraint > initialStart) {
        initialStart = constraint;
    }

    // Check if task has children
    const hasChildren = tasks.some(t => t.parentId === task.id);

    scheduledTasksMap.set(task.id, {
      ...task,
      startDate: initialStart,
      endDate: addDays(initialStart, task.duration),
      level: 0,
      visible: true,
      wbs: '',
      hasChildren
    });
  });

  // 2. Resolve Dependencies (Predecessors)
  let changed = true;
  let iterations = 0;
  const MAX_ITERATIONS = tasks.length * 2; 

  while (changed && iterations < MAX_ITERATIONS) {
    changed = false;
    iterations++;

    for (const task of tasks) {
      const currentScheduled = scheduledTasksMap.get(task.id)!;
      let maxDependencyEndDate = new Date(projectStartDate);

      // Check Constraint
      const constraint = task.startConstraint ? new Date(task.startConstraint) : null;
      if (constraint && constraint > maxDependencyEndDate) {
          maxDependencyEndDate = new Date(constraint);
      }

      // Check Dependencies
      for (const depId of task.dependencies) {
        const depTask = scheduledTasksMap.get(depId);
        if (depTask) {
           if (depTask.endDate.getTime() > maxDependencyEndDate.getTime()) {
             maxDependencyEndDate = new Date(depTask.endDate);
           }
        }
      }

      if (maxDependencyEndDate.getTime() !== currentScheduled.startDate.getTime()) {
        scheduledTasksMap.set(task.id, {
          ...currentScheduled,
          startDate: maxDependencyEndDate,
          endDate: addDays(maxDependencyEndDate, task.duration)
        });
        changed = true;
      }
    }
  }

  // 3. Rollup: Summary Tasks derive Start/End/Progress from children
  const processRollup = (parentId: string): { start: number, end: number, progress: number, duration: number } | null => {
    const children = tasks.filter(t => t.parentId === parentId);
    
    // Base case: No children, return self (leaf or empty summary)
    if (children.length === 0) {
       const leaf = scheduledTasksMap.get(parentId);
       if (!leaf) return null;
       return {
         start: leaf.startDate.getTime(),
         end: leaf.endDate.getTime(),
         progress: leaf.progress,
         duration: leaf.duration
       };
    }

    let minStart: number | null = null;
    let maxEnd: number | null = null;
    let totalDuration = 0;
    let weightedProgress = 0;

    children.forEach(child => {
       const childStats = processRollup(child.id);
       
       if (childStats) {
         if (minStart === null || childStats.start < minStart) minStart = childStats.start;
         if (maxEnd === null || childStats.end > maxEnd) maxEnd = childStats.end;
         
         const dur = childStats.end - childStats.start; 
         totalDuration += dur;
         weightedProgress += (childStats.progress * dur);
       }
    });

    if (minStart !== null && maxEnd !== null) {
      const newStart = new Date(minStart);
      const newEnd = new Date(maxEnd);
      const newDuration = Math.ceil((newEnd.getTime() - newStart.getTime()) / (1000 * 60 * 60 * 24));
      const newProgress = totalDuration > 0 ? Math.round(weightedProgress / totalDuration) : 0;

      // Update the parent (summary) in the map
      const parentTask = scheduledTasksMap.get(parentId)!;
      scheduledTasksMap.set(parentId, {
        ...parentTask,
        startDate: newStart,
        endDate: newEnd,
        duration: newDuration,
        progress: newProgress
      });

      return {
        start: minStart,
        end: maxEnd,
        progress: newProgress,
        duration: newDuration
      };
    }

    return null;
  };

  const roots = tasks.filter(t => t.parentId === null);
  roots.forEach(root => {
      processRollup(root.id);
  });

  // 4. Flatten for display
  return flattenTasks(tasks, scheduledTasksMap);
};

export const getProjectStats = (tasks: ScheduledTask[]): ProjectStats | null => {
  if (tasks.length === 0) {
     return {
        totalTasks: 0,
        completedTasks: 0,
        overallProgress: 0,
        categoryProgress: [],
        goLiveDate: new Date(),
        projectDuration: 0
     };
  }

  // Map to hold aggregation by Root Task Name (Section)
  const sectionMap = new Map<string, { total: number, count: number, weightedTotal: number, durationSum: number }>();
  
  // Create a quick lookup map for all tasks to traverse up
  const taskLookup = new Map<string, ScheduledTask>();
  tasks.forEach(t => taskLookup.set(t.id, t));

  // Identify "Leaf" tasks (tasks that contribute to progress)
  // A leaf is any 'task' type OR a 'summary' type that has NO children (acts as standalone)
  const leafTasks = tasks.filter(t => !t.hasChildren);
  
  leafTasks.forEach(t => {
    // 1. Find the Root Ancestor for this task
    let current = t;
    while (current.parentId) {
      const parent = taskLookup.get(current.parentId);
      if (!parent) break; // Should not happen if data integrity is good
      current = parent;
    }
    const rootName = current.name; // This is the Section Name

    // 2. Aggregate stats
    if (!sectionMap.has(rootName)) {
        sectionMap.set(rootName, { total: 0, count: 0, weightedTotal: 0, durationSum: 0 });
    }
    const section = sectionMap.get(rootName)!;
    
    section.total += t.progress;
    section.count += 1;
    section.weightedTotal += t.progress * t.duration;
    section.durationSum += t.duration;
  });

  // Format for Dashboard
  const categoryProgress = Array.from(sectionMap.entries()).map(([name, data]) => ({
    name,
    progress: data.durationSum > 0 ? Math.round(data.weightedTotal / data.durationSum) : 0,
    count: data.count
  }));

  // Overall calculations
  const goLiveDate = leafTasks.length > 0 ? new Date(Math.max(...leafTasks.map(t => t.endDate.getTime()))) : new Date();
  const start = leafTasks.length > 0 ? new Date(Math.min(...leafTasks.map(t => t.startDate.getTime()))) : new Date();
  const totalDuration = leafTasks.length > 0 ? Math.ceil((goLiveDate.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) : 0;
  
  const totalProjectDuration = leafTasks.reduce((acc, t) => acc + t.duration, 0);
  const totalWeightedProgress = leafTasks.reduce((acc, t) => acc + (t.progress * t.duration), 0);
  const overallProgress = totalProjectDuration > 0 ? Math.round(totalWeightedProgress / totalProjectDuration) : 0;

  return {
    goLiveDate,
    projectDuration: totalDuration,
    categoryProgress, 
    overallProgress,
    totalTasks: leafTasks.length,
    completedTasks: leafTasks.filter(t => t.progress === 100).length
  };
};
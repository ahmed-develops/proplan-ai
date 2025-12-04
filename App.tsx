import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { TaskInput, TaskCategory, ScheduledTask } from './types';
import { calculateSchedule, getProjectStats } from './utils/scheduler';
import { GanttChart } from './components/GanttChart';
import { TaskTable } from './components/TaskTable';
import { Dashboard } from './components/Dashboard';
import { AIPlanner } from './components/AIPlanner';

// Persistence Keys
const STORAGE_KEY_TASKS = 'proplan_tasks';
const STORAGE_KEY_START_DATE = 'proplan_start_date';
const STORAGE_KEY_THEME = 'proplan_theme';

// Helper to create category roots
const createInitialTasks = (): TaskInput[] => {
  const categoryRoots: TaskInput[] = Object.values(TaskCategory).map(cat => ({
    id: `cat-${cat.replace(/\s+/g, '-').toLowerCase()}`,
    name: cat,
    category: cat, // It belongs to itself roughly
    duration: 0,
    dependencies: [],
    progress: 0,
    parentId: null,
    isExpanded: true,
    type: 'summary'
  }));

  // Add some sample child tasks
  const sampleTasks: TaskInput[] = [
    { 
      id: '1', name: 'Project Initiation', category: TaskCategory.VENTURE_BUILDING, 
      duration: 2, dependencies: [], progress: 100, 
      parentId: `cat-${TaskCategory.VENTURE_BUILDING.replace(/\s+/g, '-').toLowerCase()}`, isExpanded: true, type: 'task'
    },
    { 
      id: '2', name: 'Market Research', category: TaskCategory.MARKETING, 
      duration: 5, dependencies: ['1'], progress: 80, 
      parentId: `cat-${TaskCategory.MARKETING.replace(/\s+/g, '-').toLowerCase()}`, isExpanded: true, type: 'task'
    },
    { 
      id: '3', name: 'Frontend Arch', category: TaskCategory.TECHNOLOGY, 
      duration: 3, dependencies: ['1'], progress: 100, 
      parentId: `cat-${TaskCategory.TECHNOLOGY.replace(/\s+/g, '-').toLowerCase()}`, isExpanded: true, type: 'task'
    },
  ];

  return [...categoryRoots, ...sampleTasks];
};

const App: React.FC = () => {
  // Initialize Project Start Date from Storage
  const [projectStartDate, setProjectStartDate] = useState<Date>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_START_DATE);
    return saved ? new Date(saved) : new Date();
  });

  // Initialize Tasks from Storage
  const [tasks, setTasks] = useState<TaskInput[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_TASKS);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Hydrate Date objects from strings
        return parsed.map((t: any) => ({
          ...t,
          startConstraint: t.startConstraint ? new Date(t.startConstraint) : undefined
        }));
      } catch (e) {
        console.error("Failed to load tasks from storage", e);
        return createInitialTasks();
      }
    }
    return createInitialTasks();
  });

  // Initialize Dark Mode from Storage
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY_THEME);
    return saved === 'true';
  });
  
  // Resizable Dashboard State
  const [dashboardHeight, setDashboardHeight] = useState(300);
  const [isResizing, setIsResizing] = useState(false);

  // Derived state: Schedule with calculated dates
  const scheduledTasks: ScheduledTask[] = useMemo(() => {
    return calculateSchedule(tasks, projectStartDate);
  }, [tasks, projectStartDate]);

  // Derived state: Statistics
  const stats = useMemo(() => getProjectStats(scheduledTasks), [scheduledTasks]);

  // Scroll Synchronization Refs
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const ganttScrollRef = useRef<HTMLDivElement>(null);
  const isSyncingLeft = useRef(false);
  const isSyncingRight = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Persistence Effects
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_TASKS, JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_START_DATE, projectStartDate.toISOString());
  }, [projectStartDate]);

  // Dark Mode Effect & Persistence
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_THEME, String(isDarkMode));
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  useEffect(() => {
    const tableEl = tableScrollRef.current;
    const ganttEl = ganttScrollRef.current;

    if (!tableEl || !ganttEl) return;

    const handleTableScroll = () => {
      if (!isSyncingLeft.current) {
        isSyncingRight.current = true;
        ganttEl.scrollTop = tableEl.scrollTop;
      }
      isSyncingLeft.current = false;
    };

    const handleGanttScroll = () => {
      if (!isSyncingRight.current) {
        isSyncingLeft.current = true;
        tableEl.scrollTop = ganttEl.scrollTop;
      }
      isSyncingRight.current = false;
    };

    tableEl.addEventListener('scroll', handleTableScroll);
    ganttEl.addEventListener('scroll', handleGanttScroll);

    return () => {
      tableEl.removeEventListener('scroll', handleTableScroll);
      ganttEl.removeEventListener('scroll', handleGanttScroll);
    };
  }, []);

  // Resize Handlers
  const startResizing = useCallback((mouseDownEvent: React.MouseEvent) => {
    setIsResizing(true);
  }, []);

  const stopResizing = useCallback(() => {
    setIsResizing(false);
  }, []);

  const resize = useCallback(
    (mouseMoveEvent: MouseEvent) => {
      if (isResizing) {
        const newHeight = mouseMoveEvent.clientY - 60; // Offset for header roughly
        if (newHeight > 50 && newHeight < window.innerHeight - 100) {
          setDashboardHeight(newHeight);
        }
      }
    },
    [isResizing]
  );

  useEffect(() => {
    window.addEventListener("mousemove", resize);
    window.addEventListener("mouseup", stopResizing);
    return () => {
      window.removeEventListener("mousemove", resize);
      window.removeEventListener("mouseup", stopResizing);
    };
  }, [resize, stopResizing]);

  const handleUpdateTask = (id: string, updates: Partial<TaskInput>) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
  };

  const handleDeleteTask = (id: string) => {
    setTasks(prev => {
      const idsToDelete = new Set<string>();
      const collectChildren = (parentId: string) => {
        idsToDelete.add(parentId);
        prev.filter(t => t.parentId === parentId).forEach(c => collectChildren(c.id));
      };
      collectChildren(id);
      return prev.filter(t => !idsToDelete.has(t.id));
    });
  };

  // Add a NEW ROOT SECTION (Summary Type)
  const handleAddTask = () => {
    const newTask: TaskInput = {
      id: `section-${Date.now()}`,
      name: 'New Section',
      category: TaskCategory.OTHER,
      duration: 1, // Default placeholder duration
      dependencies: [],
      progress: 0,
      parentId: null, // Always create at root level
      isExpanded: true,
      type: 'summary' // Create as a Summary/Folder type
    };
    
    setTasks([...tasks, newTask]);
  };

  const handleAddSubTask = (parentId: string) => {
    setTasks(prev => {
      const parent = prev.find(t => t.id === parentId);
      const category = parent ? parent.category : TaskCategory.OTHER;

      // 1. Update the parent to be a summary and expanded
      const updatedTasks = prev.map(t => {
         if (t.id === parentId) {
           return { ...t, type: 'summary', isExpanded: true } as TaskInput;
         }
         return t;
      });
      
      // 2. Create the new child task
      const newTask: TaskInput = {
        id: `task-${Date.now()}`,
        name: 'New Subtask',
        category: category,
        duration: 1,
        dependencies: [],
        progress: 0,
        parentId: parentId,
        isExpanded: true,
        type: 'task'
      };
      return [...updatedTasks, newTask];
    });
  };

  const handleToggleExpand = (id: string) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, isExpanded: !t.isExpanded } : t));
  };

  const handlePlanGenerated = (newGeneratedTasks: any[]) => {
    const currentTaskIds = new Set(tasks.map(t => t.id));

    const convertedTasks: TaskInput[] = newGeneratedTasks.map((item, index) => {
       const catId = `cat-${(item.category || 'Other').replace(/\s+/g, '-').toLowerCase()}`;
       const parentExists = currentTaskIds.has(catId);
       
       return {
         id: `gen-${Date.now()}-${index}`,
         name: item.name,
         category: item.category as TaskCategory,
         duration: item.duration,
         progress: 0,
         dependencies: [],
         // If category parent missing, add as root task
         parentId: parentExists ? catId : null,
         isExpanded: true,
         type: 'task',
         _originalDepIndices: item.dependencyIndices || [] 
       } as any;
    });

    // Fix dependencies
    convertedTasks.forEach((t: any, i) => {
       t.dependencies = t._originalDepIndices.map((depIdx: number) => convertedTasks[depIdx]?.id).filter(Boolean);
       delete t._originalDepIndices;
    });

    setTasks(prev => {
       return [...prev, ...convertedTasks];
    });
  };

  // --- Export / Import Logic ---
  const handleExport = () => {
    const data = {
      tasks,
      projectStartDate,
      version: 1
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `proplan-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (json.tasks && json.projectStartDate) {
          // Confirm before overwriting
          if (window.confirm("Importing will overwrite your current project data. Continue?")) {
             const loadedTasks = json.tasks.map((t: any) => ({
                ...t,
                startConstraint: t.startConstraint ? new Date(t.startConstraint) : undefined
             }));
             setTasks(loadedTasks);
             setProjectStartDate(new Date(json.projectStartDate));
          }
        } else {
          alert("Invalid project file structure.");
        }
      } catch (err) {
        console.error("Invalid project file", err);
        alert("Failed to read project file.");
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset input to allow same file selection again
  };

  return (
    <div className="h-screen bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100 font-sans flex flex-col overflow-hidden transition-colors duration-200">
      {/* Hidden File Input for Import */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
        accept=".json" 
        className="hidden" 
      />

      {/* Header */}
      <header className="bg-white dark:bg-gray-800 border-b border-gray-300 dark:border-gray-700 z-30 flex-shrink-0 shadow-sm h-14 transition-colors duration-200">
        <div className="w-full px-4 sm:px-6 h-full flex items-center justify-between">
          <div className="flex items-center space-x-3">
             <div className="bg-gradient-to-br from-indigo-500 to-purple-600 rounded p-1">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
             </div>
             <h1 className="text-lg font-bold text-gray-800 dark:text-white">ProPlan AI</h1>
          </div>
          
          <div className="flex items-center space-x-4">
             {/* Import Button */}
             <button 
                onClick={handleImportClick}
                className="p-2 rounded-full text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700 focus:outline-none transition-colors"
                title="Import Project"
             >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
             </button>

             {/* Export Button */}
             <button 
                onClick={handleExport}
                className="p-2 rounded-full text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700 focus:outline-none transition-colors"
                title="Export Project"
             >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
             </button>

             {/* Dark Mode Toggle */}
             <button 
                onClick={() => setIsDarkMode(!isDarkMode)}
                className="p-2 rounded-full text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700 focus:outline-none transition-colors"
                title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
             >
                {isDarkMode ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                  </svg>
                )}
             </button>

             <div className="flex items-center bg-gray-100 dark:bg-gray-700 rounded px-2 py-1 border border-gray-200 dark:border-gray-600 transition-colors">
                <span className="text-xs font-semibold text-gray-500 dark:text-gray-300 mr-2 uppercase">Start Date:</span>
                <input 
                  type="date" 
                  value={projectStartDate.toISOString().split('T')[0]} 
                  onChange={(e) => setProjectStartDate(new Date(e.target.value))}
                  className="bg-transparent text-sm font-medium text-gray-800 dark:text-gray-100 border-none focus:ring-0 p-0 h-6 w-32"
                />
             </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        
        {/* Dashboard Top Panel - Resizable */}
        <div 
          className="flex-shrink-0 bg-gray-50 dark:bg-gray-900 overflow-y-auto overflow-x-hidden transition-colors duration-200"
          style={{ height: dashboardHeight, minHeight: 0 }}
        >
          <div className="p-4 max-w-7xl mx-auto h-full">
             <Dashboard stats={stats} isDarkMode={isDarkMode} />
          </div>
        </div>

        {/* Resizer Handle */}
        <div 
          onMouseDown={startResizing}
          className="h-2 bg-gray-200 dark:bg-gray-700 hover:bg-indigo-400 dark:hover:bg-indigo-500 cursor-row-resize flex items-center justify-center flex-shrink-0 transition-colors z-20 border-y border-gray-300 dark:border-gray-600"
        >
          <div className="w-12 h-1 bg-gray-400 dark:bg-gray-500 rounded-full"></div>
        </div>

        {/* Workspace: Split View */}
        <div className="flex-1 flex flex-row overflow-hidden bg-white dark:bg-gray-800 min-h-0 transition-colors duration-200">
          {/* Left: Task Table */}
          <div className="w-[60%] lg:w-[45%] flex flex-col h-full border-r border-gray-300 dark:border-gray-700 z-10 shadow-lg">
            <TaskTable 
              tasks={scheduledTasks} 
              onUpdateTask={handleUpdateTask} 
              onDeleteTask={handleDeleteTask}
              onAddSubTask={handleAddSubTask}
              onToggleExpand={handleToggleExpand}
              onAddTask={handleAddTask}
              tableRef={tableScrollRef}
            />
          </div>

          {/* Right: Gantt Chart */}
          <div className="flex-1 flex flex-col h-full min-w-0">
            <GanttChart 
              tasks={scheduledTasks} 
              projectStartDate={projectStartDate}
              scrollRef={ganttScrollRef}
              isDarkMode={isDarkMode}
            />
          </div>
        </div>
      </div>

      {/* AI Assistant */}
      <AIPlanner onPlanGenerated={handlePlanGenerated} />

      {/* Overlay for resizing to prevent text selection */}
      {isResizing && (
        <div className="fixed inset-0 z-50 cursor-row-resize" style={{ background: 'transparent' }} />
      )}
    </div>
  );
};

export default App;
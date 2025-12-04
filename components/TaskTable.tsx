import React, { useState, useEffect, useRef } from 'react';
import { TaskInput, TaskCategory, ScheduledTask } from '../types';

interface TaskTableProps {
  tasks: ScheduledTask[];
  onUpdateTask: (id: string, updates: Partial<TaskInput>) => void;
  onDeleteTask: (id: string) => void;
  onAddSubTask: (parentId: string) => void;
  onToggleExpand: (id: string) => void;
  onAddTask?: () => void;
  tableRef: React.RefObject<HTMLDivElement | null>;
}

const NumberInput: React.FC<{
  value: number;
  min?: number;
  max?: number;
  onUpdate: (val: number) => void;
  className?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}> = ({ value, min = 0, max, onUpdate, className, inputRef }) => {
  const [localValue, setLocalValue] = useState<string>(value.toString());

  useEffect(() => {
    setLocalValue(value.toString());
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalValue(e.target.value);
  };

  const handleBlur = () => {
    let val = parseInt(localValue);
    if (isNaN(val)) {
      val = min;
    } else {
      if (min !== undefined && val < min) val = min;
      if (max !== undefined && val > max) val = max;
    }
    setLocalValue(val.toString());
    if (val !== value) {
      onUpdate(val);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  return (
    <input
      ref={inputRef}
      type="number"
      className={className}
      value={localValue}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      min={min}
      max={max}
    />
  );
};

const DependencyInput: React.FC<{
  task: ScheduledTask;
  tasks: ScheduledTask[];
  onUpdate: (newDeps: string[]) => void;
  isEditing: boolean;
}> = ({ task, tasks, onUpdate, isEditing }) => {
  
  const getDependencyString = () => {
    return task.dependencies
      .map(depId => {
        const index = tasks.findIndex(t => t.id === depId);
        return index !== -1 ? tasks[index].wbs : null;
      })
      .filter(wbs => wbs !== null)
      .join(', ');
  };

  const [value, setValue] = useState(getDependencyString());

  useEffect(() => {
    setValue(getDependencyString());
  }, [task.dependencies, tasks]);

  const handleBlur = () => {
    // Parse WBS like "1.1", "2" etc. to find task IDs
    const wbsTokens = value.split(',').map(s => s.trim()).filter(s => s);
    
    const newDepIds = wbsTokens.map(token => {
      const found = tasks.find(t => t.wbs === token);
      return found ? found.id : null;
    }).filter((id): id is string => id !== null && id !== task.id);

    const currentDepsSet = new Set(task.dependencies);
    const newDepsSet = new Set(newDepIds);
    
    if (currentDepsSet.size !== newDepsSet.size || !newDepIds.every(id => currentDepsSet.has(id))) {
       onUpdate(newDepIds);
    } else {
       setValue(getDependencyString());
    }
  };

  if (!isEditing) {
    const depStr = getDependencyString();
    return (
      <div className="w-full h-full px-2 flex items-center justify-center text-xs text-gray-600 dark:text-gray-400 truncate cursor-default">
        {depStr || '-'}
      </div>
    );
  }

  return (
    <input 
      type="text"
      className="w-full h-8 px-2 bg-white dark:bg-gray-700 border border-indigo-200 dark:border-gray-600 rounded focus:ring-2 focus:ring-indigo-500 text-center text-xs text-gray-900 dark:text-white"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
};

export const TaskTable: React.FC<TaskTableProps> = ({ 
  tasks, 
  onUpdateTask, 
  onDeleteTask, 
  onAddSubTask, 
  onToggleExpand, 
  onAddTask, 
  tableRef 
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [activeField, setActiveField] = useState<string | null>(null);
  const [originalData, setOriginalData] = useState<Partial<TaskInput> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const rowHeight = 40; 

  const visibleTasks = tasks.filter(t => t.visible);
  
  // Effect to handle auto-focus
  useEffect(() => {
    if (editingId && activeField && inputRef.current) {
      inputRef.current.focus();
    }
  }, [editingId, activeField]);

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: '2-digit' });
  };
  
  const formatInputDate = (date: Date) => {
    return date.toISOString().split('T')[0];
  };

  const formatFinishDate = (date: Date) => {
    const d = new Date(date);
    d.setDate(d.getDate() - 1); 
    return formatDate(d);
  };
  
  const formatFinishInputDate = (date: Date) => {
    const d = new Date(date);
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  };

  const handleSave = () => {
    setEditingId(null);
    setOriginalData(null);
    setActiveField(null);
  };

  const handleEdit = (task: ScheduledTask, field: string | null = null) => {
    setOriginalData({
      name: task.name,
      duration: task.duration,
      dependencies: [...task.dependencies],
      progress: task.progress,
      startConstraint: task.startConstraint
    });
    setEditingId(task.id);
    setActiveField(field);
  };

  const handleCancel = () => {
    if (editingId && originalData) {
      onUpdateTask(editingId, originalData);
    }
    setEditingId(null);
    setOriginalData(null);
    setActiveField(null);
  };

  const handleDateChange = (task: ScheduledTask, type: 'start' | 'finish', newDateStr: string) => {
      const newDate = new Date(newDateStr);
      if (isNaN(newDate.getTime())) return; // Invalid date

      if (type === 'start') {
          const currentEndDate = task.endDate;
          const diffTime = currentEndDate.getTime() - newDate.getTime();
          let newDuration = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          
          if (newDuration < 1) newDuration = 1;

          onUpdateTask(task.id, {
              startConstraint: newDate,
              duration: newDuration
          });
      } else {
          const targetFinishInclusive = new Date(newDateStr);
          const targetEndDate = new Date(targetFinishInclusive);
          targetEndDate.setDate(targetEndDate.getDate() + 1);

          const diffTime = targetEndDate.getTime() - task.startDate.getTime();
          let newDuration = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

          if (newDuration < 1) newDuration = 1;

          onUpdateTask(task.id, {
              duration: newDuration
          });
      }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-gray-800 select-none transition-colors duration-200">
      {/* Toolbar */}
      <div className="flex-none flex items-center justify-between px-2 bg-gray-50 dark:bg-gray-900 border-b border-gray-300 dark:border-gray-700 h-12 transition-colors">
        <div className="flex items-center space-x-2">
            <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wide">Work Breakdown</h3>
            {/* Show Add Task button ALWAYS */}
            {onAddTask && (
                <button 
                    onClick={onAddTask}
                    className="p-1 bg-indigo-50 dark:bg-indigo-900/50 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-600 dark:text-indigo-400 rounded transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-indigo-500"
                    title="Add New Section"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clipRule="evenodd" />
                    </svg>
                </button>
            )}
        </div>
        <div className="text-[10px] text-gray-500 dark:text-gray-400 italic">Manage your project hierarchy</div>
      </div>

      {/* Table Content */}
      <div ref={tableRef} className="flex-1 overflow-auto relative">
        <table className="min-w-max border-collapse text-xs w-full">
          <thead className="bg-gray-100 dark:bg-gray-900 sticky top-0 z-20 shadow-sm transition-colors">
            <tr className="h-10">
              <th className="border-r border-b border-gray-300 dark:border-gray-700 w-14 text-center text-gray-500 dark:text-gray-400 font-semibold bg-gray-100 dark:bg-gray-900 sticky left-0 z-30 transition-colors">WBS</th>
              <th className="border-r border-b border-gray-300 dark:border-gray-700 px-2 text-left text-gray-700 dark:text-gray-300 font-semibold w-64 bg-gray-100 dark:bg-gray-900 min-w-[250px] transition-colors">Task Name</th>
              <th className="border-r border-b border-gray-300 dark:border-gray-700 px-2 text-center text-gray-700 dark:text-gray-300 font-semibold w-16 bg-gray-100 dark:bg-gray-900 transition-colors">Dur.</th>
              <th className="border-r border-b border-gray-300 dark:border-gray-700 px-2 text-center text-gray-700 dark:text-gray-300 font-semibold w-36 bg-gray-100 dark:bg-gray-900 transition-colors">Start</th>
              <th className="border-r border-b border-gray-300 dark:border-gray-700 px-2 text-center text-gray-700 dark:text-gray-300 font-semibold w-36 bg-gray-100 dark:bg-gray-900 transition-colors">Finish</th>
              <th className="border-r border-b border-gray-300 dark:border-gray-700 px-2 text-center text-gray-700 dark:text-gray-300 font-semibold w-24 bg-gray-100 dark:bg-gray-900 transition-colors">Predec.</th>
              <th className="border-r border-b border-gray-300 dark:border-gray-700 px-2 text-center text-gray-700 dark:text-gray-300 font-semibold w-16 bg-gray-100 dark:bg-gray-900 transition-colors">%</th>
              <th className="border-b border-gray-300 dark:border-gray-700 w-20 bg-gray-100 dark:bg-gray-900 text-center font-semibold text-gray-600 dark:text-gray-400 transition-colors">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-gray-800 transition-colors">
            {visibleTasks.map((task) => {
               const isEditing = editingId === task.id;
               const isSummary = task.type === 'summary';
               const isEmptySummary = isSummary && !task.hasChildren;

               return (
              <tr 
                key={task.id} 
                className={`group hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors ${isSummary ? 'bg-gray-50 dark:bg-gray-750' : ''}`}
                style={{ height: rowHeight }}
              >
                {/* WBS */}
                <td className="border-r border-b border-gray-200 dark:border-gray-700 text-center bg-gray-50 dark:bg-gray-750 text-gray-500 dark:text-gray-400 font-mono text-[10px] sticky left-0 z-10 group-hover:bg-blue-100 dark:group-hover:bg-gray-700 transition-colors">
                  {task.wbs}
                </td>
                
                {/* Task Name */}
                <td className="border-r border-b border-gray-200 dark:border-gray-700 p-0">
                    <div 
                      className="flex items-center h-full relative pr-2"
                      style={{ paddingLeft: `${task.level * 16 + 8}px` }}
                    >
                      {isSummary && (
                        <button 
                          onClick={() => onToggleExpand(task.id)}
                          className="mr-1 text-gray-500 hover:text-indigo-600 dark:text-gray-400 dark:hover:text-indigo-400 focus:outline-none flex-shrink-0"
                        >
                          <svg className={`w-3 h-3 transform transition-transform ${task.isExpanded ? 'rotate-90' : ''}`} fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                          </svg>
                        </button>
                      )}
                      {!isSummary && <span className="w-4 mr-1 inline-block flex-shrink-0"></span>}
                      
                      {isEditing ? (
                        <input 
                          ref={activeField === 'name' ? inputRef : null}
                          className={`flex-1 min-w-0 h-8 px-2 bg-white dark:bg-gray-700 border border-indigo-200 dark:border-gray-600 rounded focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-white ${isSummary ? 'font-bold' : 'font-medium'}`}
                          value={task.name}
                          onChange={(e) => onUpdateTask(task.id, { name: e.target.value })}
                        />
                      ) : (
                        <span 
                          className={`flex-1 min-w-0 truncate cursor-default py-1 ${isSummary ? 'font-bold text-gray-800 dark:text-gray-100' : 'font-medium text-gray-700 dark:text-gray-300'}`}
                          onClick={() => !isSummary && handleEdit(task, 'name')}
                        >
                          {task.name}
                        </span>
                      )}

                      {/* Add Subtask Button */}
                      <button
                        onClick={() => onAddSubTask(task.id)}
                        className={`ml-2 flex-shrink-0 flex items-center justify-center h-5 w-5 rounded-full transition-colors shadow-sm ${
                          isSummary 
                            ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-500' 
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-400 dark:text-gray-500 hover:bg-indigo-100 hover:text-indigo-600 dark:hover:bg-indigo-900 dark:hover:text-indigo-300'
                        }`}
                        title="Add subtask"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clipRule="evenodd" />
                        </svg>
                      </button>
                    </div>
                </td>

                {/* Duration */}
                <td className="border-r border-b border-gray-200 dark:border-gray-700 p-0 text-center">
                   <div className="flex items-center justify-center h-full px-1">
                    {isEmptySummary ? (
                       <span className="text-gray-400 dark:text-gray-600">-</span>
                    ) : !isSummary && isEditing ? (
                      <NumberInput 
                        inputRef={activeField === 'duration' ? inputRef : null}
                        value={task.duration}
                        min={1}
                        onUpdate={(val) => onUpdateTask(task.id, { duration: val })}
                        className="w-full h-8 px-1 text-center bg-white dark:bg-gray-700 border border-indigo-200 dark:border-gray-600 rounded focus:ring-2 focus:ring-indigo-500 font-mono text-gray-900 dark:text-white"
                      />
                    ) : (
                      <span 
                        className={`text-gray-900 dark:text-gray-300 text-xs w-full block cursor-pointer ${isSummary ? 'font-bold opacity-70' : ''}`}
                        onClick={() => !isSummary && handleEdit(task, 'duration')}
                      >
                        {task.duration}
                      </span>
                    )}
                   </div>
                </td>

                {/* Start Date */}
                <td className="border-r border-b border-gray-200 dark:border-gray-700 p-0 text-center text-gray-600 dark:text-gray-400">
                   {isEmptySummary ? (
                      <span className="text-gray-400 dark:text-gray-600 text-center block w-full">-</span>
                   ) : !isSummary && isEditing ? (
                       <div className="relative w-full h-full flex items-center px-1">
                         <input 
                           id={`start-date-${task.id}`}
                           ref={activeField === 'start' ? inputRef : null}
                           onFocus={() => setActiveField('start')}
                           type="date"
                           value={formatInputDate(task.startDate)}
                           onChange={(e) => handleDateChange(task, 'start', e.target.value)}
                           className="w-full h-8 px-1 text-center bg-white dark:bg-gray-700 border border-indigo-200 dark:border-gray-600 rounded focus:ring-2 focus:ring-indigo-500 text-xs text-gray-900 dark:text-white pr-8"
                         />
                         <div className="absolute right-2 top-1/2 transform -translate-y-1/2 pointer-events-none text-gray-700 dark:text-gray-300">
                           <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                           </svg>
                         </div>
                       </div>
                   ) : (
                       <div 
                         className={`w-full h-full flex items-center justify-center space-x-2 px-1 ${!isSummary ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700' : ''}`}
                         onClick={() => !isSummary && handleEdit(task, 'start')}
                         title={!isSummary ? "Click to edit date" : ""}
                       >
                         <span className="text-[11px] truncate flex-1 text-center">
                           {formatDate(task.startDate)}
                         </span>
                       </div>
                   )}
                </td>

                {/* Finish Date */}
                <td className="border-r border-b border-gray-200 dark:border-gray-700 p-0 text-center text-gray-600 dark:text-gray-400">
                    {isEmptySummary ? (
                       <span className="text-gray-400 dark:text-gray-600 text-center block w-full">-</span>
                    ) : !isSummary && isEditing ? (
                       <div className="relative w-full h-full flex items-center px-1">
                         <input 
                           id={`finish-date-${task.id}`}
                           ref={activeField === 'finish' ? inputRef : null}
                           onFocus={() => setActiveField('finish')}
                           type="date"
                           value={formatFinishInputDate(task.endDate)}
                           onChange={(e) => handleDateChange(task, 'finish', e.target.value)}
                           className="w-full h-8 px-1 text-center bg-white dark:bg-gray-700 border border-indigo-200 dark:border-gray-600 rounded focus:ring-2 focus:ring-indigo-500 text-xs text-gray-900 dark:text-white pr-8"
                         />
                         <div className="absolute right-2 top-1/2 transform -translate-y-1/2 pointer-events-none text-gray-700 dark:text-gray-300">
                           <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                           </svg>
                         </div>
                       </div>
                   ) : (
                       <div 
                         className={`w-full h-full flex items-center justify-center space-x-2 px-1 ${!isSummary ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700' : ''}`}
                         onClick={() => !isSummary && handleEdit(task, 'finish')}
                         title={!isSummary ? "Click to edit date" : ""}
                       >
                         <span className="text-[11px] truncate flex-1 text-center">
                           {formatFinishDate(task.endDate)}
                         </span>
                       </div>
                   )}
                </td>

                {/* Predecessors */}
                <td className="border-r border-b border-gray-200 dark:border-gray-700 p-0">
                  {!isSummary && (
                    <DependencyInput 
                      task={task} 
                      tasks={tasks}
                      onUpdate={(newDeps) => onUpdateTask(task.id, { dependencies: newDeps })} 
                      isEditing={isEditing}
                    />
                  )}
                </td>

                {/* Progress */}
                <td className="border-r border-b border-gray-200 dark:border-gray-700 p-0 relative">
                   {isEmptySummary ? (
                      <span className="w-full h-full flex items-center justify-center text-gray-400 dark:text-gray-600 text-xs">-</span>
                   ) : (
                     <>
                        <div 
                         className="absolute top-1 bottom-1 left-0 bg-green-100 dark:bg-green-900/30 transition-all duration-300" 
                         style={{ width: `${task.progress}%` }} 
                       />
                       {!isSummary && isEditing ? (
                         <div className="relative z-10 w-full px-1">
                           <NumberInput 
                            value={task.progress}
                            min={0}
                            max={100}
                            onUpdate={(val) => onUpdateTask(task.id, { progress: val })}
                            className="w-full h-8 text-center bg-white dark:bg-gray-700 border border-indigo-200 dark:border-gray-600 rounded focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-white font-mono"
                          />
                         </div>
                       ) : (
                         <span className="relative z-10 w-full h-full flex items-center justify-center text-gray-900 dark:text-gray-200 font-bold text-xs">
                            {task.progress}%
                         </span>
                       )}
                     </>
                   )}
                </td>

                {/* Actions */}
                <td className="border-b border-gray-200 dark:border-gray-700 px-1 text-center bg-white dark:bg-gray-800 transition-colors">
                  <div className="flex justify-center items-center space-x-2 h-full">
                    {isEditing ? (
                      <>
                        <button 
                          onClick={handleSave}
                          className="text-green-600 hover:text-green-800 dark:text-green-400 dark:hover:text-green-300 p-1 rounded hover:bg-green-50 dark:hover:bg-green-900/30 transition-colors"
                          title="Save Task"
                        >
                           <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                        </button>
                        <button 
                          onClick={handleCancel}
                          className="text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 p-1 rounded hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                          title="Cancel"
                        >
                           <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                           </svg>
                        </button>
                      </>
                    ) : (
                      <>
                        <button 
                          onClick={() => handleEdit(task)}
                          className="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 p-1 rounded hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
                          title="Edit Task"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                            <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                          </svg>
                        </button>
                        <button 
                          onClick={() => onDeleteTask(task.id)}
                          className="text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400 p-1 rounded hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                          title="Delete Task"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                          </svg>
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );})}
            
            <tr style={{ height: rowHeight }}>
                <td className="border-r border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 sticky left-0 transition-colors"></td>
                <td colSpan={7} className="border-b border-gray-100 dark:border-gray-800 transition-colors"></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
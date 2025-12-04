import React, { useMemo, useState, useRef, useEffect } from 'react';
import { ScheduledTask } from '../types';

interface GanttChartProps {
  tasks: ScheduledTask[];
  projectStartDate: Date;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  isDarkMode?: boolean;
}

export const GanttChart: React.FC<GanttChartProps> = ({ tasks, projectStartDate, scrollRef, isDarkMode = false }) => {
  const [zoom, setZoom] = useState(40); // Pixels per day
  const rowHeight = 40; 
  const headerHeight = 40; 
  const headerRef = useRef<HTMLDivElement>(null);

  // Colors based on theme
  const colors = {
    bg: isDarkMode ? '#1f2937' : '#ffffff', // gray-800 vs white
    headerBg: isDarkMode ? '#111827' : '#f9fafb', // gray-900 vs gray-50
    border: isDarkMode ? '#374151' : '#e5e7eb', // gray-700 vs gray-200
    grid: isDarkMode ? '#374151' : '#f3f4f6', // gray-700 vs gray-100
    text: isDarkMode ? '#9ca3af' : '#6b7280', // gray-400 vs gray-500
    textStrong: isDarkMode ? '#e5e7eb' : '#374151', // gray-200 vs gray-700
    weekend: isDarkMode ? '#111827' : '#f9fafb', // gray-900 vs gray-50
    dependency: isDarkMode ? '#6b7280' : '#94a3b8', // gray-500 vs slate-400
    summaryBar: isDarkMode ? '#4b5563' : '#374151', // gray-600 vs gray-700
    summaryEnd: isDarkMode ? '#9ca3af' : '#111827', // gray-400 vs gray-900
  };

  // Filter for visible tasks only for rendering rows
  const visibleTasks = useMemo(() => tasks.filter(t => t.visible), [tasks]);

  const { chartWidth, chartHeight, minDate, maxDate } = useMemo(() => {
    if (visibleTasks.length === 0 && tasks.length === 0) return { chartWidth: 0, chartHeight: 0, minDate: new Date(), maxDate: new Date() };

    // Use all tasks for date range, but visible tasks for height
    const allStart = tasks.map(t => t.startDate.getTime());
    const allEnd = tasks.map(t => t.endDate.getTime());

    const min = new Date(allStart.length ? Math.min(...allStart) : new Date().getTime());
    const max = new Date(allEnd.length ? Math.max(...allEnd) : new Date().getTime());
    
    max.setDate(max.getDate() + 20); 
    min.setDate(min.getDate() - 3);

    const totalDays = Math.ceil((max.getTime() - min.getTime()) / (1000 * 60 * 60 * 24));
    
    return {
      chartWidth: Math.max(totalDays * zoom, 800),
      chartHeight: visibleTasks.length * rowHeight, 
      minDate: min,
      maxDate: max
    };
  }, [tasks, visibleTasks, zoom, rowHeight]);

  useEffect(() => {
    const body = scrollRef.current;
    const header = headerRef.current;
    if (!body || !header) return;

    const handleScroll = () => {
      header.scrollLeft = body.scrollLeft;
    };

    body.addEventListener('scroll', handleScroll);
    return () => body.removeEventListener('scroll', handleScroll);
  }, [scrollRef]);

  const getX = (date: Date) => {
    const diffTime = date.getTime() - minDate.getTime();
    const diffDays = diffTime / (1000 * 60 * 60 * 24);
    return diffDays * zoom;
  };

  const ticks = [];
  const currentDate = new Date(minDate);
  while (currentDate <= maxDate) {
    ticks.push(new Date(currentDate));
    currentDate.setDate(currentDate.getDate() + 1);
  }

  return (
    <div className="flex flex-col h-full bg-white dark:bg-gray-800 select-none transition-colors duration-200">
      {/* Controls */}
      <div className="flex-none flex items-center justify-between px-2 bg-gray-50 dark:bg-gray-900 border-b border-gray-300 dark:border-gray-700 h-12 transition-colors">
        <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wide">Timeline View</h3>
        <div className="flex space-x-1 text-xs">
          <button onClick={() => setZoom(Math.max(20, zoom - 5))} className="px-2 py-1 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 shadow-sm font-medium transition-colors">-</button>
          <button onClick={() => setZoom(Math.min(100, zoom + 5))} className="px-2 py-1 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 shadow-sm font-medium transition-colors">+</button>
        </div>
      </div>
      
      {/* Timeline Header */}
      <div 
        ref={headerRef}
        className="flex-none overflow-hidden bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 transition-colors"
        style={{ height: headerHeight }}
      >
        <div style={{ width: chartWidth, height: '100%', position: 'relative' }}>
            <svg width="100%" height="100%">
               {ticks.map((tick, i) => {
                 const x = getX(tick);
                 const isWeekStart = tick.getDay() === 1;
                 return (
                   <g key={i}>
                     <line x1={x} y1={20} x2={x} y2="100%" stroke={isWeekStart ? colors.border : colors.grid} strokeWidth={1} />
                     <text 
                       x={x + zoom/2} 
                       y={30} 
                       textAnchor="middle"
                       className="text-[10px] font-medium"
                       fill={colors.text}
                     >
                       {tick.getDate()}
                     </text>
                     {isWeekStart && (
                        <text x={x + 2} y={14} className="text-[10px] font-bold uppercase" fill={colors.textStrong}>
                           {tick.toLocaleDateString('en-US', { month: 'short' })}
                        </text>
                     )}
                   </g>
                 )
               })}
            </svg>
        </div>
      </div>

      {/* Gantt Body */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-auto bg-white dark:bg-gray-800 transition-colors"
      >
        <div style={{ width: chartWidth, height: Math.max(chartHeight, 100), position: 'relative' }}>
          
          <svg width="100%" height="100%" className="absolute top-0 left-0 block">
            
            <defs>
              <pattern id="grid" width={zoom} height={rowHeight} patternUnits="userSpaceOnUse">
                <line x1={zoom} y1="0" x2={zoom} y2={rowHeight} stroke={colors.grid} strokeWidth="1" />
                <line x1="0" y1={rowHeight} x2={zoom} y2={rowHeight} stroke={colors.grid} strokeWidth="1" />
              </pattern>
              <marker id="arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6" fill={colors.dependency} />
              </marker>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />

            {/* Vertical Day Lines */}
            {ticks.map((tick, i) => {
               if (tick.getDay() === 0 || tick.getDay() === 6) {
                 return <rect key={`wk-${i}`} x={getX(tick)} y={0} width={zoom} height="100%" fill={colors.weekend} />
               }
               return null;
            })}
             {ticks.map((tick, i) => {
               if (tick.getDay() === 1) {
                 return <line key={`l-${i}`} x1={getX(tick)} y1={0} x2={getX(tick)} y2="100%" stroke={colors.border} />
               }
               return null;
            })}

            {/* Dependency Lines */}
            {visibleTasks.map((task, i) => {
                if (task.type === 'summary') return null; 

                const targetY = i * rowHeight + rowHeight / 2;
                const startX = getX(task.startDate);

                return task.dependencies.map(depId => {
                    const depIndex = visibleTasks.findIndex(t => t.id === depId);
                    if (depIndex === -1) return null; 
                    
                    const depTask = visibleTasks[depIndex];
                    const sourceY = depIndex * rowHeight + rowHeight / 2;
                    const endX = getX(depTask.endDate);
                    
                    return (
                        <path 
                            key={`${task.id}-${depId}`}
                            d={`M ${endX} ${sourceY} 
                                C ${endX + 15} ${sourceY}, ${startX - 15} ${targetY}, ${startX} ${targetY}`}
                            fill="none"
                            stroke={colors.dependency}
                            strokeWidth={1.5}
                            markerEnd="url(#arrow)"
                        />
                    );
                });
            })}

            {/* Task Bars */}
            {visibleTasks.map((task, i) => {
              const startX = getX(task.startDate);
              const endX = getX(task.endDate);
              const width = Math.max(endX - startX, 4); 
              const y = i * rowHeight + 10;
              const barHeight = rowHeight - 20;

              if (task.type === 'summary') {
                 if (!task.hasChildren) return null; // Don't render bracket if no children

                 // Render Summary Bracket
                 return (
                   <g key={task.id} className="cursor-pointer">
                      <path 
                        d={`M ${startX} ${y + barHeight} L ${startX} ${y} L ${endX} ${y} L ${endX} ${y + barHeight} L ${startX} ${y + barHeight} Z`}
                        fill={colors.summaryBar} 
                        opacity={0.8}
                      />
                      {/* Triangle ends for summary style */}
                      <path d={`M ${startX} ${y} L ${startX} ${y+barHeight} L ${startX+5} ${y} Z`} fill={colors.summaryEnd}/>
                      <path d={`M ${endX} ${y} L ${endX} ${y+barHeight} L ${endX-5} ${y} Z`} fill={colors.summaryEnd}/>
                      
                      <text 
                        x={endX + 10} 
                        y={y + barHeight - 4} 
                        className="text-[11px] font-bold"
                        fill={colors.textStrong}
                      >
                        {task.name}
                      </text>
                   </g>
                 );
              }

              // Normal Task
              return (
                <g key={task.id} className="cursor-pointer group">
                  <rect 
                    x={startX} 
                    y={y + 2} 
                    width={width} 
                    height={barHeight - 4} 
                    rx={2}
                    fill="#4f46e5"
                    className="hover:fill-indigo-500 transition-colors shadow-sm"
                  />
                  {task.progress > 0 && (
                    <rect 
                       x={startX} 
                       y={y + (barHeight-4)/2 + 1} 
                       width={width * (task.progress / 100)} 
                       height={2} 
                       fill="rgba(255,255,255,0.8)"
                    />
                  )}
                  <text 
                    x={endX + 8} 
                    y={y + barHeight - 4} 
                    className="text-[10px] font-medium opacity-0 group-hover:opacity-100 transition-opacity"
                    fill={colors.text}
                  >
                    {task.name}
                  </text>
                </g>
              );
            })}

          </svg>
        </div>
      </div>
    </div>
  );
};
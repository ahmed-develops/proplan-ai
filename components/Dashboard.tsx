import React from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';
import { ProjectStats } from '../types';

interface DashboardProps {
  stats: ProjectStats | null;
  isDarkMode?: boolean;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];

export const Dashboard: React.FC<DashboardProps> = ({ stats, isDarkMode = false }) => {
  
  if (!stats) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {/* Stat Cards */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col justify-between transition-colors">
        <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">Go Live Date</h3>
        <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">
          {stats.goLiveDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
        </p>
        <p className="text-xs text-gray-400 dark:text-gray-500">Total duration: {stats.projectDuration} days</p>
      </div>

      <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col justify-between transition-colors">
        <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">Overall Progress</h3>
        <p className="text-2xl font-bold text-green-600 dark:text-green-400">{stats.overallProgress}%</p>
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5 mt-2">
          <div className="bg-green-600 dark:bg-green-500 h-1.5 rounded-full" style={{ width: `${stats.overallProgress}%` }}></div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col justify-between transition-colors">
        <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">Tasks</h3>
        <div className="flex items-baseline space-x-2">
          <span className="text-2xl font-bold text-gray-800 dark:text-white">{stats.completedTasks}</span>
          <span className="text-sm text-gray-500 dark:text-gray-400">/ {stats.totalTasks} completed</span>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col justify-center items-center transition-colors">
         {/* Simple Pie for breakdown */}
         <div className="w-full h-24">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats.categoryProgress}
                  cx="50%"
                  cy="50%"
                  innerRadius={25}
                  outerRadius={40}
                  paddingAngle={5}
                  dataKey="count"
                  stroke={isDarkMode ? "#1f2937" : "#fff"}
                >
                  {stats.categoryProgress.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: isDarkMode ? '#1f2937' : '#fff',
                    borderColor: isDarkMode ? '#374151' : '#e5e7eb',
                    color: isDarkMode ? '#f3f4f6' : '#1f2937',
                    borderRadius: '8px'
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
         </div>
         <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">Task Distribution</p>
      </div>

      {/* Main Chart: Category Progress */}
      <div className="col-span-1 md:col-span-2 lg:col-span-4 bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 transition-colors">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white mb-4">Progress by Section</h3>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={stats.categoryProgress}
              layout="vertical"
              margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={isDarkMode ? "#374151" : "#e5e7eb"} />
              <XAxis type="number" domain={[0, 100]} stroke={isDarkMode ? "#9ca3af" : "#6b7280"} tick={{ fill: isDarkMode ? "#9ca3af" : "#6b7280" }} />
              <YAxis dataKey="name" type="category" width={100} tick={{fontSize: 12, fill: isDarkMode ? "#9ca3af" : "#6b7280"}} stroke={isDarkMode ? "#9ca3af" : "#6b7280"} />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: isDarkMode ? '#1f2937' : '#fff',
                  borderColor: isDarkMode ? '#374151' : '#e5e7eb',
                  color: isDarkMode ? '#f3f4f6' : '#1f2937',
                  borderRadius: '8px', 
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' 
                }}
                cursor={{fill: isDarkMode ? 'rgba(255,255,255,0.05)' : 'transparent'}}
              />
              <Bar dataKey="progress" name="Completion %" radius={[0, 4, 4, 0]}>
                {stats.categoryProgress.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
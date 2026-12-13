import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Cell,
    PieChart,
    Pie,
} from 'recharts';
import { 
    TrendingUp, 
    BarChart3, 
    Clock, 
    Filter, 
    Download, 
    Calendar,
    ChevronRight,
    ArrowUpRight,
    Package,
    Activity
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { canUseFeature } from '../utils/planLimits';
import UpgradePrompt from '../components/UpgradePrompt';

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = Array.from({ length: 24 }, (_, i) => `${i}:00`);

const Reports = () => {
    const { user } = useAuth();
    const [days, setDays] = useState(30);

    if (user?.planType === 'free') {
        return (
            <UpgradePrompt 
                feature="Advanced Reports" 
                description="Unlock deep business insights like traffic heatmaps, fastest-selling items, and peak hour analysis to grow your business faster." 
            />
        );
    }

    const { data: fastestSelling, isLoading: loadingFastest } = useQuery({
        queryKey: ['fastest-selling', days],
        queryFn: async () => {
            const res = await axios.get(`/api/analytics/fastest-selling?days=${days}`);
            return res.data;
        }
    });

    const { data: heatmapData, isLoading: loadingHeatmap } = useQuery({
        queryKey: ['heatmap', days],
        queryFn: async () => {
            const res = await axios.get(`/api/analytics/heatmap?days=${days}`);
            return res.data;
        }
    });

    const { data: hourlyStats, isLoading: loadingHourly } = useQuery({
        queryKey: ['hourly', days],
        queryFn: async () => {
            const res = await axios.get(`/api/analytics/hourly?days=${days}`);
            return res.data;
        }
    });

    // Process heatmap data into a 2D array [day][hour]
    const processedHeatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
    let maxHeat = 0;
    (heatmapData || []).forEach((item: any) => {
        // MongoDB dayOfWeek is 1 (Sun) to 7 (Sat)
        const d = item.dayOfWeek - 1;
        const h = item.hour;
        if (processedHeatmap[d] && h !== undefined) {
            processedHeatmap[d][h] = item.count;
            if (item.count > maxHeat) maxHeat = item.count;
        }
    });

    const COLORS = ['#0B1F3A', '#EA580C', '#1D3F72', '#F97316', '#334E78', '#FB923C', '#132D52', '#C2410C', '#476591', '#FDBA74'];

    return (
        <div className="space-y-8 pb-20 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white p-6 md:p-8 rounded-3xl border border-slate-200/80 shadow-sm">
                <div className="flex items-center gap-4">
                    <div className="w-14 h-14 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-lg shadow-navy-950/20 shrink-0">
                        <BarChart3 size={28} />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-navy-900 tracking-tight leading-none mb-1.5">Advanced Reports</h1>
                        <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px] flex items-center gap-2">
                            <Activity size={12} className="text-accent-600" />
                            Deep Business Insights & Analytics
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 bg-navy-50 p-1.5 rounded-2xl border border-navy-100 overflow-x-auto no-scrollbar max-w-full">
                    {[7, 30, 90, 365].map((d) => (
                        <button
                            key={d}
                            onClick={() => setDays(d)}
                            className={cn(
                                "px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all duration-200 whitespace-nowrap flex-shrink-0",
                                days === d 
                                    ? "bg-navy-900 text-white shadow-md" 
                                    : "text-slate-600 hover:text-navy-900 hover:bg-white/70"
                            )}
                        >
                            Last {d === 365 ? 'Year' : d + ' Days'}
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Fastest Selling Items */}
                <div className="bg-white border border-slate-200/80 shadow-sm rounded-3xl p-6 md:p-8 relative overflow-hidden group">
                    <div className="absolute -top-4 -right-4 p-8 text-navy-50 opacity-60 group-hover:scale-105 transition-transform duration-700 pointer-events-none">
                        <TrendingUp size={150} />
                    </div>
                    
                    <div className="flex items-center justify-between mb-6 relative z-10">
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-md shadow-navy-950/15">
                                <TrendingUp size={22} />
                            </div>
                            <h3 className="text-lg font-black text-navy-900 tracking-tight uppercase">Fastest Selling Items</h3>
                        </div>
                        <button className="p-2.5 bg-navy-50 text-navy-700 rounded-xl hover:bg-accent-600 hover:text-white transition-all border border-navy-100">
                            <Download size={18} />
                        </button>
                    </div>

                    <div className="h-[380px] w-full relative z-10">
                        {loadingFastest ? (
                            <div className="flex items-center justify-center h-full animate-pulse text-navy-300">
                                <Activity size={40} className="animate-spin" />
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={fastestSelling} layout="vertical" margin={{ left: 40, right: 30, top: 10, bottom: 10 }}>
                                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                                    <XAxis type="number" hide />
                                    <YAxis 
                                        dataKey="name" 
                                        type="category" 
                                        axisLine={false} 
                                        tickLine={false} 
                                        width={100}
                                        tick={{ fill: '#334155', fontSize: 10, fontWeight: 800 }}
                                    />
                                    <Tooltip 
                                        cursor={{ fill: 'rgba(11, 31, 58, 0.04)' }}
                                        content={({ active, payload }: any) => {
                                            if (active && payload && payload.length) {
                                                const data = payload[0].payload;
                                                return (
                                                    <div className="bg-navy-950 text-white border border-navy-800 p-4 rounded-2xl shadow-2xl">
                                                        <p className="text-[10px] font-black text-accent-400 uppercase tracking-widest mb-2">{data.name}</p>
                                                        <div className="space-y-1">
                                                            <div className="flex justify-between gap-4 text-xs">
                                                                <span className="text-slate-300">Sold Quantity:</span>
                                                                <span className="font-black text-white">{data.totalQuantity} {data.unit}</span>
                                                            </div>
                                                            <div className="flex justify-between gap-4 text-xs">
                                                                <span className="text-slate-300">Revenue:</span>
                                                                <span className="font-black text-emerald-400">₹{data.totalRevenue?.toLocaleString()}</span>
                                                            </div>
                                                            <div className="flex justify-between gap-4 text-xs text-accent-300">
                                                                <span className="font-bold">Total Sales:</span>
                                                                <span className="font-black">{data.saleCount} times</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        }}
                                    />
                                    <Bar dataKey="totalQuantity" radius={[0, 8, 8, 0]} barSize={20}>
                                        {(fastestSelling || []).map((_: any, index: number) => (
                                            <Cell 
                                                key={`cell-${index}`} 
                                                fill={COLORS[index % COLORS.length] || '#0B1F3A'} 
                                                fillOpacity={0.92} 
                                            />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>

                {/* Hourly Sales Traffic */}
                <div className="bg-white border border-slate-200/80 shadow-sm rounded-3xl p-6 md:p-8 relative overflow-hidden group">
                    <div className="absolute -top-4 -right-4 p-8 text-accent-50 opacity-70 group-hover:scale-105 transition-transform duration-700 pointer-events-none">
                        <Clock size={150} />
                    </div>
                    
                    <div className="flex items-center justify-between mb-6 relative z-10">
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 bg-accent-50 text-accent-600 border border-accent-100 rounded-2xl flex items-center justify-center">
                                <Clock size={22} />
                            </div>
                            <h3 className="text-lg font-black text-navy-900 tracking-tight uppercase">Hourly Peak Traffic</h3>
                        </div>
                    </div>

                    <div className="h-[380px] w-full relative z-10">
                        {loadingHourly ? (
                             <div className="flex items-center justify-center h-full animate-pulse text-navy-300">
                                <Activity size={40} className="animate-spin" />
                             </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={hourlyStats} margin={{ top: 20, right: 20, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                    <XAxis 
                                        dataKey="hour" 
                                        axisLine={false} 
                                        tickLine={false}
                                        tick={{ fill: '#475569', fontSize: 10, fontWeight: 800 }}
                                        tickFormatter={(h) => `${h}:00`}
                                    />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#475569', fontSize: 10, fontWeight: 800 }} />
                                    <Tooltip 
                                        cursor={{ fill: 'rgba(234, 88, 12, 0.06)' }}
                                        content={({ active, payload }: any) => {
                                            if (active && payload && payload.length) {
                                                return (
                                                    <div className="bg-navy-950 text-white border border-navy-800 p-4 rounded-2xl shadow-2xl">
                                                        <p className="text-[10px] font-black text-accent-400 uppercase tracking-widest mb-1">{payload[0].payload.hour}:00 Hour</p>
                                                        <p className="text-sm font-black text-white">{payload[0].value} Invoices Generated</p>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        }}
                                    />
                                    <Bar dataKey="count" radius={[8, 8, 0, 0]} fill="#EA580C" fillOpacity={0.92} barSize={16} />
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>
            </div>

            {/* Sales Heatmap (Crowd Analysis) */}
            <div className="bg-white border border-slate-200/80 shadow-sm rounded-3xl p-6 md:p-10 relative overflow-visible group">
                <div className="relative z-10">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-lg shadow-navy-950/15">
                                <Calendar size={24} />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-navy-900 tracking-tight uppercase">Traffic Heatmap</h3>
                                <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest">Weekly peak hours & crowd analysis</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-4 bg-navy-50/70 px-5 py-3 rounded-2xl border border-navy-100">
                            <div className="flex items-center gap-3">
                                <span className="text-[10px] font-black text-navy-700 uppercase tracking-widest">Intensity:</span>
                                <div className="flex items-center gap-1.5">
                                    <div className="w-4 h-4 rounded-md bg-slate-100 border border-slate-200"></div>
                                    <div className="w-4 h-4 rounded-md bg-navy-100"></div>
                                    <div className="w-4 h-4 rounded-md bg-navy-300"></div>
                                    <div className="w-4 h-4 rounded-md bg-navy-700"></div>
                                    <div className="w-4 h-4 rounded-md bg-accent-600 shadow-sm"></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto no-scrollbar pb-6 relative z-10">
                        <div className="min-w-[900px] space-y-2.5 pt-14">
                            {/* Hours Label */}
                            <div className="flex items-center gap-6 relative z-0">
                                <div className="w-24 shrink-0"></div>
                                <div className="flex-1 grid grid-cols-24 gap-2">
                                    {HOURS.map((h) => (
                                        <div key={h} className="text-[8px] md:text-[9px] font-black text-slate-400 text-center uppercase tracking-tighter">
                                            {h}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {processedHeatmap.map((dayRow, dayIdx) => (
                                <div key={dayIdx} className="flex items-center gap-6 group/row relative hover:z-[100] overflow-visible">
                                    <div className="w-24 shrink-0 text-xs font-black text-slate-600 uppercase tracking-[0.15em] group-hover/row:text-accent-600 transition-colors">
                                        {DAYS_OF_WEEK[dayIdx]}
                                    </div>
                                    <div className="flex-1 grid grid-cols-24 gap-2 h-11">
                                        {dayRow.map((count, hourIdx) => {
                                            const intensity = maxHeat > 0 ? count / maxHeat : 0;
                                            return (
                                                <div 
                                                    key={hourIdx}
                                                    className={cn(
                                                        "rounded-lg transition-all duration-300 hover:scale-125 hover:z-20 cursor-pointer relative group/cell ring-2 ring-transparent hover:ring-accent-400 shadow-sm hover:shadow-xl",
                                                        count === 0 ? "bg-slate-50 border border-slate-100" : intensity > 0.7 ? "bg-accent-600" : "bg-navy-800"
                                                    )}
                                                    style={{ 
                                                        opacity: count === 0 ? 0.65 : 0.25 + (intensity * 0.75),
                                                    }}
                                                >
                                                    {/* Custom Tooltip on Hover */}
                                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 px-3 py-2 bg-navy-950 text-white text-[10px] font-black rounded-xl opacity-0 group-hover/cell:opacity-100 pointer-events-none transition-all scale-75 group-hover/cell:scale-100 whitespace-nowrap z-[200] shadow-2xl border border-navy-800">
                                                        <div className="flex flex-col items-center gap-0.5">
                                                            <span className="text-accent-400">{DAYS_OF_WEEK[dayIdx]} • {hourIdx}:00</span>
                                                            <span className="text-xs">{count} Sales</span>
                                                        </div>
                                                        <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[6px] border-t-navy-950"></div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 text-white p-6 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-lg shadow-navy-950/15">
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 bg-white/10 border border-white/10 rounded-xl flex items-center justify-center text-accent-400">
                                <Clock size={20} />
                            </div>
                            <div>
                                <p className="text-xs font-black uppercase tracking-tight">Traffic Peak Analysis</p>
                                <p className="text-[11px] text-navy-200 font-medium">Darker navy & bright orange cells indicate your highest billing hours.</p>
                            </div>
                        </div>
                        <button className="px-6 py-3 bg-accent-600 hover:bg-accent-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-accent-600/25 transition-all active:scale-95">
                            View Detailed Logs
                        </button>
                    </div>
                </div>
            </div>

            {/* Insight Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-7 bg-white border border-slate-200/80 rounded-3xl flex flex-col gap-4 group hover:shadow-lg hover:border-navy-200 transition-all duration-300">
                    <div className="w-12 h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-transform">
                        <TrendingUp size={22} />
                    </div>
                    <div>
                        <h4 className="font-black text-navy-900 uppercase tracking-tight text-sm">Growth Trend</h4>
                        <p className="text-xs text-slate-500 font-medium mt-1">Identify which products are gaining popularity this month.</p>
                    </div>
                    <ChevronRight size={20} className="text-slate-300 ml-auto mt-auto group-hover:text-accent-600 group-hover:translate-x-1 transition-all" />
                </div>
                <div className="p-7 bg-white border border-slate-200/80 rounded-3xl flex flex-col gap-4 group hover:shadow-lg hover:border-navy-200 transition-all duration-300">
                    <div className="w-12 h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Package size={22} />
                    </div>
                    <div>
                        <h4 className="font-black text-navy-900 uppercase tracking-tight text-sm">Stock Turnover</h4>
                        <p className="text-xs text-slate-500 font-medium mt-1">See how fast your inventory is being converted to sales.</p>
                    </div>
                    <ChevronRight size={20} className="text-slate-300 ml-auto mt-auto group-hover:text-accent-600 group-hover:translate-x-1 transition-all" />
                </div>
                <div className="p-7 bg-white border border-slate-200/80 rounded-3xl flex flex-col gap-4 group hover:shadow-lg hover:border-navy-200 transition-all duration-300">
                    <div className="w-12 h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-transform">
                        <ArrowUpRight size={22} />
                    </div>
                    <div>
                        <h4 className="font-black text-navy-900 uppercase tracking-tight text-sm">Profit Optimization</h4>
                        <p className="text-xs text-slate-500 font-medium mt-1">Focus on items that bring the highest profit margins.</p>
                    </div>
                    <ChevronRight size={20} className="text-slate-300 ml-auto mt-auto group-hover:text-accent-600 group-hover:translate-x-1 transition-all" />
                </div>
            </div>
        </div>
    );
};

export default Reports;

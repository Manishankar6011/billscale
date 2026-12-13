import React, { useState, useEffect, useRef } from 'react';
import { Search, UserPlus, Phone, User } from 'lucide-react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import type { Customer } from '../types';

interface CustomerSearchProps {
    onSelect: (customer: Customer) => void;
    onAddNew: (searchQuery: string) => void;
    initialValue?: string;
}

const CustomerSearch: React.FC<CustomerSearchProps> = ({ onSelect, onAddNew, initialValue = '' }) => {
    const { user } = useAuth();
    const [query, setQuery] = useState(initialValue);
    const [results, setResults] = useState<Customer[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        const searchTimeout = setTimeout(async () => {
            // Fetch if query is 2+ chars OR if query is empty (to get recent)
            if (query.length >= 2 || query === '') {
                setLoading(true);
                try {
                    const res = await axios.get(`/api/customers/search?query=${query}`, {
                        headers: { Authorization: `Bearer ${user?.token}` }
                    });
                    setResults(res.data);
                } catch (err) {
                    console.error('Customer search error:', err);
                } finally {
                    setLoading(false);
                }
            } else {
                setResults([]);
            }
        }, 300);

        return () => clearTimeout(searchTimeout);
    }, [query, user?.token]);

    return (
        <div ref={wrapperRef} className="relative w-full">
            <div className="relative group">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-accent-600 transition-colors">
                    <Search size={18} />
                </div>
                <input
                    type="text"
                    className="w-full bg-surface border border-slate-200 rounded-2xl py-3.5 pl-12 pr-4 text-navy-900 focus:bg-white focus:border-navy-700 focus:ring-4 focus:ring-navy-900/10 transition-all font-bold placeholder:font-medium text-sm outline-none"
                    placeholder="Search Name or Mobile Number..."
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setIsOpen(true);
                    }}
                    onFocus={() => setIsOpen(true)}
                />
            </div>

            {isOpen && (
                <div className="absolute z-[100] w-full mt-2 bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="max-h-60 overflow-y-auto custom-scrollbar">
                        {query === '' && results.length > 0 && (
                            <div className="px-4 py-3 bg-navy-50/90 border-b border-navy-100">
                                <p className="text-[10px] font-black uppercase tracking-widest text-navy-700">Recent Customers</p>
                            </div>
                        )}
                        {loading ? (
                            <div className="p-4 text-center text-navy-700 text-xs font-bold uppercase tracking-widest animate-pulse">
                                Searching...
                            </div>
                        ) : results.length > 0 ? (
                            results.map((customer) => (
                                <button
                                    key={customer._id}
                                    type="button"
                                    onClick={() => {
                                        onSelect(customer);
                                        setQuery(customer.name);
                                        setIsOpen(false);
                                    }}
                                    className="w-full flex items-center justify-between p-4 hover:bg-accent-50/70 transition-all text-left group border-b border-slate-100/70 last:border-b-0"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-navy-50 text-navy-800 rounded-xl flex items-center justify-center group-hover:bg-navy-900 group-hover:text-accent-400 transition-colors">
                                            <User size={20} />
                                        </div>
                                        <div>
                                            <p className="font-bold text-navy-900 tracking-tight group-hover:text-accent-700 transition-colors">{customer.name}</p>
                                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1">
                                                <Phone size={10} /> {customer.phone}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {customer.totalDue !== undefined && customer.totalDue > 0 ? (
                                            <span className="text-[11px] font-black text-rose-600 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-xl">
                                                Due: ₹{customer.totalDue.toLocaleString()}
                                            </span>
                                        ) : null}
                                        <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                                            <div className="px-3 py-1 bg-accent-600 text-white text-[10px] font-black uppercase rounded-lg shadow-sm">Select</div>
                                        </div>
                                    </div>
                                </button>
                            ))
                        ) : (
                            <div className="p-6 text-center">
                                <p className="text-slate-400 text-sm font-medium mb-3">No customers found matching "{query}"</p>
                            </div>
                        )}
                        
                        {/* Always show Add New button if there's a search query */}
                        <button
                            type="button"
                            onClick={() => {
                                onAddNew(query);
                                setIsOpen(false);
                            }}
                            className="w-full flex items-center gap-3 p-4 bg-navy-900 text-white hover:bg-accent-600 transition-all text-left group"
                        >
                            <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center text-accent-400 group-hover:text-white">
                                <UserPlus size={20} />
                            </div>
                            <div>
                                <p className="font-bold tracking-tight">Create New Customer</p>
                                <p className="text-[10px] font-black uppercase tracking-widest text-white/75">Add "{query}" to database</p>
                            </div>
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CustomerSearch;

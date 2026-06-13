import React, { useState, useEffect, useRef } from 'react';
import { reportService, authService } from '../services/api';
import { 
  UploadCloud, FileText, Trash2, LogOut, MessageSquare, Send, 
  AlertTriangle, CheckCircle2, Sparkles, Plus, ChevronRight, 
  User, Download, LayoutDashboard, FileUp, RefreshCw, Activity
} from 'lucide-react';

function Dashboard({ onLogout }) {
  const [reports, setReports] = useState([]);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [reportDetail, setReportDetail] = useState(null);
  const [activeTab, setActiveTab] = useState('summary'); // 'summary', 'metrics', 'raw'
  const [chatMessages, setChatMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [userEmail, setUserEmail] = useState('');

  const chatEndRef = useRef(null);

  useEffect(() => {
    setUserEmail(localStorage.getItem('mediexplain_email') || 'Patient');
    fetchReports();
  }, []);

  useEffect(() => {
    if (selectedReportId) {
      fetchReportDetail(selectedReportId);
    } else {
      setReportDetail(null);
      setChatMessages([]);
    }
  }, [selectedReportId]);

  useEffect(() => {
    // Auto-scroll chat to bottom
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isChatLoading]);

  const fetchReports = async () => {
    try {
      const data = await reportService.getReports();
      setReports(data);
    } catch (err) {
      console.error('Error fetching reports:', err);
    }
  };

  const fetchReportDetail = async (id) => {
    try {
      const data = await reportService.getReportDetail(id);
      setReportDetail(data);
      setChatMessages(data.chat_history || []);
    } catch (err) {
      console.error('Error fetching report details:', err);
    }
  };

  // Upload Handlers
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      uploadFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      uploadFile(e.target.files[0]);
    }
  };

  const uploadFile = async (file) => {
    setIsUploading(true);
    setUploadProgress(10);
    try {
      const result = await reportService.uploadReport(file, (progressEvent) => {
        const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        // Map native progress to slightly slower to account for backend AI processing delay
        setUploadProgress(Math.min(percentCompleted * 0.9, 90));
      });
      setUploadProgress(100);
      setTimeout(() => {
        setIsUploading(false);
        setUploadProgress(0);
        fetchReports();
        setSelectedReportId(result.id);
      }, 500);
    } catch (err) {
      console.error('Upload failed:', err);
      alert(err.response?.data?.detail || 'Failed to upload and analyze report.');
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  // Delete Handler
  const handleDeleteReport = async (id, e) => {
    e.stopPropagation();
    if (window.confirm("Are you sure you want to delete this report and its chat history?")) {
      try {
        await reportService.deleteReport(id);
        if (selectedReportId === id) {
          setSelectedReportId(null);
        }
        fetchReports();
      } catch (err) {
        console.error('Error deleting report:', err);
      }
    }
  };

  // Chat Handler
  const handleSendMessage = async (e) => {
    e?.preventDefault();
    if (!inputMessage.trim() || isChatLoading || !selectedReportId) return;

    const userMsg = inputMessage;
    setInputMessage('');
    
    // Optimistic User message update
    const tempUserMsg = { sender: 'user', message: userMsg, created_at: new Date().toISOString() };
    setChatMessages((prev) => [...prev, tempUserMsg]);
    setIsChatLoading(true);

    try {
      const response = await reportService.chatWithReport(selectedReportId, userMsg);
      const aiReply = { sender: 'ai', message: response.reply, created_at: new Date().toISOString() };
      setChatMessages((prev) => [...prev, aiReply]);
    } catch (err) {
      console.error('Chat error:', err);
      const errorReply = { 
        sender: 'ai', 
        message: 'Sorry, I ran into an error scanning the document chunks. Please try asking again.', 
        created_at: new Date().toISOString() 
      };
      setChatMessages((prev) => [...prev, errorReply]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleChipClick = (promptText) => {
    setInputMessage(promptText);
  };

  // Printable Summary Export
  const handleExportSummary = () => {
    if (!reportDetail) return;
    const printContent = document.getElementById('report-summary-printable').innerHTML;
    const originalContent = document.body.innerHTML;
    
    const win = window.open('', '_blank');
    win.document.write(`
      <html>
        <head>
          <title>MediExplain AI Summary - ${reportDetail.filename}</title>
          <style>
            body { font-family: sans-serif; padding: 40px; color: #1e293b; background-color: #ffffff; line-height: 1.6; }
            h1 { color: #0284c7; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px; }
            h2 { color: #0f172a; margin-top: 30px; }
            h3 { color: #334155; }
            .finding-item { margin-bottom: 8px; }
            .metric-table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            .metric-table th, .metric-table td { border: 1px solid #cbd5e1; padding: 10px; text-align: left; }
            .metric-table th { background-color: #f1f5f9; }
            .abnormal-high { color: #e11d48; font-weight: bold; }
            .abnormal-low { color: #2563eb; font-weight: bold; }
            .disclaimer { font-style: italic; color: #64748b; font-size: 12px; margin-top: 50px; border-top: 1px solid #e2e8f0; padding-top: 15px; }
          </style>
        </head>
        <body>
          ${printContent}
        </body>
      </html>
    `);
    win.document.close();
    win.print();
  };

  return (
    <div className="min-h-screen flex bg-slate-950 text-slate-100 overflow-hidden">
      
      {/* ================= SIDEBAR ================= */}
      <aside className={`w-80 border-r border-slate-800/80 bg-slate-900/40 flex flex-col shrink-0 transition-transform duration-300 z-30
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        
        {/* Sidebar Header */}
        <div className="p-6 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-emerald-400 p-0.5 flex items-center justify-center">
              <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
                <Activity className="w-5 h-5 text-cyan-400" />
              </div>
            </div>
            <div>
              <h2 className="font-bold tracking-wide bg-gradient-to-r from-cyan-400 to-emerald-400 bg-clip-text text-transparent">MediExplain AI</h2>
              <p className="text-[10px] text-slate-400 uppercase tracking-widest font-semibold">Clinical RAG QA</p>
            </div>
          </div>
        </div>

        {/* Upload Trigger Button */}
        <div className="p-4 border-b border-slate-800/50">
          <button 
            onClick={() => setSelectedReportId(null)}
            className={`w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-slate-700/60 transition-all font-medium text-sm
              ${!selectedReportId 
                ? 'bg-gradient-to-r from-cyan-500/20 to-emerald-500/20 border-cyan-500/50 text-cyan-300 shadow-lg shadow-cyan-500/5' 
                : 'bg-slate-900/60 text-slate-300 hover:bg-slate-900 hover:text-white hover:border-slate-600'
              }`}
          >
            <Plus className="w-4 h-4" />
            Analyze New Report
          </button>
        </div>

        {/* History / Previous Reports List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 no-scrollbar">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-2 mb-2">Previous Analyses</p>
          
          {reports.length === 0 ? (
            <div className="text-center py-8 text-slate-500 text-xs italic">
              No reports uploaded yet
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                onClick={() => setSelectedReportId(rep.id)}
                className={`group flex items-center justify-between p-3.5 rounded-xl cursor-pointer transition-all border
                  ${selectedReportId === rep.id 
                    ? 'bg-slate-800/60 border-slate-700 text-cyan-400 shadow-md' 
                    : 'bg-slate-900/25 border-transparent text-slate-400 hover:bg-slate-800/30 hover:text-slate-300 hover:border-slate-800/80'
                  }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className={`w-5 h-5 shrink-0 ${selectedReportId === rep.id ? 'text-cyan-400 animate-pulse' : 'text-slate-500'}`} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate text-slate-200">{rep.filename}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {new Date(rep.created_at).toLocaleDateString(undefined, {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'})}
                    </p>
                  </div>
                </div>
                <button
                  onClick={(e) => handleDeleteReport(rep.id, e)}
                  className="opacity-0 group-hover:opacity-100 hover:text-rose-400 p-1.5 rounded-lg hover:bg-slate-800/80 transition-all text-slate-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Sidebar Footer User Details */}
        <div className="p-4 border-t border-slate-800/80 bg-slate-900/60 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center border border-slate-700">
              <User className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-300 truncate">{userEmail}</p>
              <p className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span> Secured Account
              </p>
            </div>
          </div>
          <button 
            onClick={onLogout}
            className="p-2 text-slate-500 hover:text-slate-300 hover:bg-slate-800/60 rounded-xl transition-all"
            title="Sign Out"
          >
            <LogOut className="w-4.5 h-4.5" />
          </button>
        </div>
      </aside>

      {/* ================= MAIN CONTENT ================= */}
      <main className="flex-1 flex flex-col min-w-0 relative">
        
        {/* Active workspace rendering */}
        {selectedReportId === null ? (
          
          /* ================= DRAG & DROP UPLOADER ================= */
          <div className="flex-1 flex items-center justify-center p-8 overflow-y-auto">
            {/* Visual background accents */}
            <div className="absolute top-[20%] right-[10%] w-[35%] h-[35%] bg-cyan-500/5 rounded-full blur-[100px] animate-pulse-slow"></div>
            
            <div className="max-w-2xl w-full z-10">
              <div className="text-center mb-8">
                <h1 className="text-3xl font-bold bg-gradient-to-r from-slate-100 via-cyan-100 to-slate-100 bg-clip-text text-transparent">
                  Analyze Your Medical Report
                </h1>
                <p className="text-slate-400 mt-2 text-sm max-w-md mx-auto">
                  Upload blood works, chemistry profiles, or laboratory assays to decode summaries and ask the RAG chat assistant.
                </p>
              </div>

              {/* Uploader Box */}
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                className={`glass-panel border-2 border-dashed rounded-[32px] p-12 text-center transition-all relative flex flex-col items-center justify-center min-h-[350px] shadow-2xl
                  ${dragActive 
                    ? 'border-cyan-400 bg-cyan-500/[0.04] scale-[1.01]' 
                    : 'border-slate-700/80 hover:border-slate-600 bg-slate-900/20'
                  }`}
              >
                {isUploading ? (
                  // Uploading State
                  <div className="space-y-6 w-full max-w-sm">
                    <div className="relative w-24 h-24 mx-auto">
                      {/* Dual Ring Loading Spinner */}
                      <div className="absolute inset-0 rounded-full border-4 border-cyan-500/10 animate-pulse"></div>
                      <div className="absolute inset-0 rounded-full border-4 border-t-cyan-400 border-r-cyan-400 animate-spin"></div>
                      <div className="absolute inset-3 rounded-full bg-slate-950 flex items-center justify-center border border-slate-800">
                        <RefreshCw className="w-8 h-8 text-cyan-400 animate-spin" style={{ animationDuration: '4s' }} />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-200 animate-pulse">Decoding Document...</h3>
                      <p className="text-xs text-slate-500 mt-1 max-w-[280px] mx-auto leading-relaxed">
                        Extracting tables, compiling summary guidelines and feeding neural embeddings.
                      </p>
                    </div>
                    {/* Progress Bar */}
                    <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                      <div 
                        className="bg-gradient-to-r from-cyan-400 to-emerald-400 h-full transition-all duration-300"
                        style={{ width: `${uploadProgress}%` }}
                      ></div>
                    </div>
                    <div className="text-[10px] font-semibold text-cyan-400 tracking-widest uppercase">
                      Analysis Progress: {Math.round(uploadProgress)}%
                    </div>
                  </div>
                ) : (
                  // Idle Drag-and-Drop state
                  <>
                    <div className="w-20 h-20 rounded-3xl bg-slate-800/60 border border-slate-700/50 flex items-center justify-center mb-6 shadow-inner text-slate-400 group-hover:text-cyan-400 transition-all">
                      <UploadCloud className="w-10 h-10 text-cyan-400 animate-bounce" style={{ animationDuration: '3s' }} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-200 mb-2">Drag and drop report here</h3>
                    <p className="text-xs text-slate-500 mb-6 max-w-xs leading-relaxed">
                      Accepts standard lab PDFs, JPG, PNG or scanned lab images. OCR extraction handles digital or photo reports.
                    </p>
                    
                    <label className="cursor-pointer inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-white font-medium hover:from-cyan-600 hover:to-emerald-600 transition-all active:scale-95 shadow-lg shadow-cyan-500/10 text-sm">
                      <FileUp className="w-4.5 h-4.5" />
                      Browse Files
                      <input 
                        type="file" 
                        className="hidden" 
                        onChange={handleFileChange} 
                        accept=".pdf,.png,.jpg,.jpeg,.bmp" 
                      />
                    </label>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          
          /* ================= ACTIVE REPORT DASHBOARD ================= */
          <div className="flex-1 flex flex-col min-h-0 lg:flex-row overflow-hidden relative">
            
            {/* Left Column: Decoded Details & Summary Panels */}
            <section className="flex-1 flex flex-col min-h-0 border-r border-slate-800 bg-slate-950/20">
              
              {/* Report Header Bar */}
              <div className="p-6 border-b border-slate-800 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-slate-800 flex items-center justify-center border border-slate-700 shrink-0">
                    <FileText className="w-5 h-5 text-cyan-400 animate-pulse" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-sm font-bold text-slate-100 truncate">{reportDetail?.filename}</h1>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Analyzed on {reportDetail && new Date(reportDetail.created_at).toLocaleDateString(undefined, {dateStyle: 'medium'})}
                    </p>
                  </div>
                </div>
                
                {/* Header Action Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleExportSummary}
                    disabled={!reportDetail}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-750 hover:text-white transition-all disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    Print Summary
                  </button>
                </div>
              </div>

              {/* Sub-tab selection bar */}
              <div className="flex border-b border-slate-800 shrink-0 px-6 bg-slate-900/10">
                {[
                  { id: 'summary', label: 'Executive Summary', icon: LayoutDashboard },
                  { id: 'metrics', label: 'Lab Results', icon: Activity },
                  { id: 'raw', label: 'Extracted Text', icon: FileText }
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-2 py-4 px-4 border-b-2 font-semibold text-xs tracking-wider transition-all
                        ${activeTab === tab.id 
                          ? 'border-cyan-500 text-cyan-400' 
                          : 'border-transparent text-slate-500 hover:text-slate-300'
                        }`}
                    >
                      <Icon className="w-4.5 h-4.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Tab Workspace */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                
                {/* 1. EXECUTIVE SUMMARY TAB */}
                {activeTab === 'summary' && reportDetail && (
                  <div className="space-y-6 animate-fadeIn">
                    
                    {/* Narrative Summary panel */}
                    <div className="glass-panel rounded-2xl p-6 shadow-md relative overflow-hidden">
                      <div className="absolute top-0 left-0 w-1.5 h-full bg-gradient-to-b from-cyan-500 to-emerald-400"></div>
                      <h3 className="text-sm font-bold text-cyan-400 flex items-center gap-2 mb-3 uppercase tracking-wider">
                        <Sparkles className="w-4.5 h-4.5 shrink-0" />
                        Patient-Friendly Summary
                      </h3>
                      <p className="text-sm text-slate-300 leading-relaxed font-light">
                        {reportDetail.summary_json.summary}
                      </p>
                    </div>

                    {/* Key Findings checkmarks */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="glass-panel rounded-2xl p-6 shadow-md">
                        <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2 mb-4 uppercase tracking-wider">
                          <CheckCircle2 className="w-4.5 h-4.5 text-emerald-400 shrink-0" />
                          Key Observations
                        </h3>
                        {reportDetail.summary_json.key_findings && reportDetail.summary_json.key_findings.length > 0 ? (
                          <ul className="space-y-3">
                            {reportDetail.summary_json.key_findings.map((item, idx) => (
                              <li key={idx} className="flex gap-2.5 text-xs text-slate-300 leading-relaxed">
                                <span className="text-emerald-400 font-bold mt-0.5">•</span>
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-slate-500 italic">No positive milestones mapped.</p>
                        )}
                      </div>

                      {/* Potential concerns */}
                      <div className="glass-panel rounded-2xl p-6 shadow-md">
                        <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2 mb-4 uppercase tracking-wider">
                          <AlertTriangle className="w-4.5 h-4.5 text-amber-500 shrink-0" />
                          Clinical Concerns
                        </h3>
                        {reportDetail.summary_json.concerns && reportDetail.summary_json.concerns.length > 0 ? (
                          <ul className="space-y-3">
                            {reportDetail.summary_json.concerns.map((item, idx) => (
                              <li key={idx} className="flex gap-2.5 text-xs text-slate-300 leading-relaxed">
                                <span className="text-amber-500 font-bold mt-0.5">•</span>
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium bg-emerald-500/10 p-3.5 border border-emerald-500/20 rounded-xl">
                            <CheckCircle2 className="w-4 h-4" /> No acute abnormal flags.
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Disclaimer Panel */}
                    <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-slate-500 text-[11px] leading-relaxed flex items-start gap-2.5 shadow-inner">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-slate-600 mt-0.5" />
                      <span>
                        <strong>Medical Warning:</strong> {reportDetail.summary_json.disclaimer || 'This analysis is AI-generated for informational guidance only.'}
                      </span>
                    </div>

                  </div>
                )}

                {/* 2. LAB RESULTS & ABNORMAL METRICS TAB */}
                {activeTab === 'metrics' && reportDetail && (
                  <div className="space-y-6 animate-fadeIn">
                    
                    {/* Abnormal Alert Strip */}
                    {reportDetail.summary_json.abnormal_values && reportDetail.summary_json.abnormal_values.length > 0 ? (
                      <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center gap-3 shadow-sm">
                        <div className="w-9 h-9 rounded-xl bg-rose-500/20 flex items-center justify-center shrink-0 border border-rose-500/30">
                          <AlertTriangle className="w-5 h-5 text-rose-400 animate-pulse" />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-rose-300">Out-Of-Range Health Metrics Detected</h4>
                          <p className="text-[11px] text-rose-400 mt-0.5">We extracted {reportDetail.summary_json.abnormal_values.length} biomarker values lying outside normal biological ranges.</p>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-3 shadow-sm">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/20 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-emerald-300">All Metrics Within Reference Ranges</h4>
                          <p className="text-[11px] text-emerald-400 mt-0.5">Excellent! The extraction found no clinical out-of-range metrics in this report.</p>
                        </div>
                      </div>
                    )}

                    {/* Extracted Metrics Table */}
                    <div className="glass-panel rounded-2xl shadow-md overflow-hidden">
                      <div className="p-5 border-b border-slate-800">
                        <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">Reference Range Analysis</h3>
                      </div>
                      
                      {reportDetail.summary_json.abnormal_values && reportDetail.summary_json.abnormal_values.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-slate-900/60 text-slate-500 text-[10px] font-bold uppercase tracking-wider border-b border-slate-800">
                                <th className="p-4 pl-6">Metric</th>
                                <th className="p-4">Report Value</th>
                                <th className="p-4">Normal Range</th>
                                <th className="p-4 text-center">Status</th>
                                <th className="p-4 pr-6">Explanation</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-850 text-xs">
                              {reportDetail.summary_json.abnormal_values.map((item, idx) => (
                                <tr key={idx} className="hover:bg-slate-900/30 transition-colors">
                                  <td className="p-4 pl-6 font-semibold text-slate-200">{item.metric}</td>
                                  <td className="p-4 font-mono font-medium text-slate-300">{item.value}</td>
                                  <td className="p-4 text-slate-500 font-mono">{item.normal_range}</td>
                                  <td className="p-4 text-center">
                                    <span className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border shadow-sm
                                      ${item.status === 'high' 
                                        ? 'bg-rose-500/10 border-rose-500/20 text-rose-400 shadow-rose-500/5' 
                                        : 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400 shadow-cyan-500/5'
                                      }`}
                                    >
                                      {item.status}
                                    </span>
                                  </td>
                                  <td className="p-4 pr-6 text-slate-400 leading-relaxed">{item.explanation}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="p-8 text-center text-xs text-slate-500 italic">
                          No abnormal values found. Check the "Extracted Text" tab for the full report details or consult your clinician.
                        </div>
                      )}
                    </div>

                    {/* Premium Custom Metric Visual Gauges */}
                    {reportDetail.summary_json.abnormal_values && reportDetail.summary_json.abnormal_values.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {reportDetail.summary_json.abnormal_values.map((item, idx) => (
                          <div key={idx} className="glass-panel rounded-2xl p-5 shadow-sm space-y-3">
                            <div className="flex items-center justify-between">
                              <h4 className="text-xs font-bold text-slate-200">{item.metric}</h4>
                              <span className={`text-[10px] font-bold uppercase tracking-wider
                                ${item.status === 'high' ? 'text-rose-400' : 'text-cyan-400'}`}
                              >
                                {item.value} ({item.status})
                              </span>
                            </div>
                            
                            {/* Simple Visual Scale Widget */}
                            <div className="relative pt-1.5">
                              <div className="flex mb-2 items-center justify-between text-[10px] text-slate-500 font-mono">
                                <span>Lower Limit</span>
                                <span>Normal Range: {item.normal_range}</span>
                                <span>Upper Limit</span>
                              </div>
                              <div className="overflow-hidden h-2.5 text-xs flex rounded-full bg-slate-800 border border-slate-700/50">
                                {/* Visual segment for high/low indicators */}
                                <div 
                                  className={`shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center transition-all duration-500 rounded-full
                                    ${item.status === 'high' 
                                      ? 'bg-gradient-to-r from-cyan-500 to-rose-500 w-[90%]' 
                                      : 'bg-gradient-to-r from-rose-500 to-cyan-500 w-[25%]'
                                    }`}
                                ></div>
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-400 leading-relaxed">{item.explanation}</p>
                          </div>
                        ))}
                      </div>
                    )}

                  </div>
                )}

                {/* 3. RAW EXTRACTED TEXT TAB */}
                {activeTab === 'raw' && reportDetail && (
                  <div className="glass-panel rounded-2xl p-6 shadow-md h-[450px] flex flex-col animate-fadeIn">
                    <div className="flex items-center justify-between mb-4 shrink-0">
                      <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Raw Text Log</h3>
                      <span className="text-[10px] font-semibold text-slate-500 bg-slate-900 border border-slate-850 px-2 py-1 rounded-lg">
                        {reportDetail.extracted_text ? `${reportDetail.extracted_text.length} characters` : '0 characters'}
                      </span>
                    </div>
                    <textarea
                      readOnly
                      value={reportDetail.extracted_text || 'No text extracted from this document.'}
                      className="flex-1 w-full bg-slate-950/80 border border-slate-850 rounded-xl p-4 font-mono text-[11px] text-slate-400 focus:outline-none resize-none leading-relaxed no-scrollbar"
                    />
                  </div>
                )}

              </div>

              {/* Invisible Print Layout Wrapper */}
              {reportDetail && (
                <div id="report-summary-printable" className="hidden">
                  <h1>MediExplain AI Clinical Report Summary</h1>
                  <p><strong>Source Report Document:</strong> ${reportDetail.filename}</p>
                  <p><strong>Analysis Timestamp:</strong> ${new Date(reportDetail.created_at).toLocaleString()}</p>
                  
                  <h2>1. Narrative Summary</h2>
                  <p>${reportDetail.summary_json.summary}</p>
                  
                  <h2>2. Key Discoveries</h2>
                  <ul>
                    ${reportDetail.summary_json.key_findings?.map(f => `<li class="finding-item">${f}</li>`).join('') || '<li>No milestones mapped.</li>'}
                  </ul>

                  <h2>3. Clinical Metrics Outside Boundaries</h2>
                  <table class="metric-table">
                    <thead>
                      <tr>
                        <th>Metric</th>
                        <th>Report Value</th>
                        <th>Reference Interval</th>
                        <th>Status</th>
                        <th>Explanation</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${reportDetail.summary_json.abnormal_values?.map(m => `
                        <tr>
                          <td><strong>${m.metric}</strong></td>
                          <td>${m.value}</td>
                          <td>${m.normal_range}</td>
                          <td class="${m.status === 'high' ? 'abnormal-high' : 'abnormal-low'}">${m.status.toUpperCase()}</td>
                          <td>${m.explanation}</td>
                        </tr>
                      `).join('') || '<tr><td colspan="5">No out-of-range clinical metrics found.</td></tr>'}
                    </tbody>
                  </table>

                  <h2>4. Potential Health Concerns</h2>
                  <ul>
                    ${reportDetail.summary_json.concerns?.map(c => `<li>${c}</li>`).join('') || '<li>No acute alarms flagged.</li>'}
                  </ul>

                  <div class="disclaimer">
                    <p><strong>Disclaimer:</strong> ${reportDetail.summary_json.disclaimer || 'This report is AI-generated for informational guidance only. Always consult a healthcare provider.'}</p>
                  </div>
                </div>
              )}

            </section>
            
            {/* Right Column: AI RAG Context-Constrained Chat Assistant */}
            <section className="w-full lg:w-96 flex flex-col h-[500px] lg:h-auto shrink-0 bg-slate-950/40">
              
              {/* Chat Header */}
              <div className="p-6 border-b border-slate-800 bg-slate-900/10 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping"></div>
                  <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-cyan-400" />
                    RAG Chat Assistant
                  </h3>
                </div>
              </div>

              {/* Quick Prompt Chips */}
              <div className="px-6 py-3 bg-slate-900/15 border-b border-slate-800 shrink-0 overflow-x-auto flex gap-2 no-scrollbar">
                {[
                  'Summarize report',
                  'Explain abnormal values',
                  'What should I ask my doctor?',
                  'Explain cholesterol'
                ].map((chipText, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleChipClick(chipText)}
                    className="shrink-0 text-[10px] font-semibold text-slate-400 hover:text-cyan-400 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg hover:border-cyan-500/30 hover:bg-slate-800/20 active:scale-95 transition-all"
                  >
                    {chipText}
                  </button>
                ))}
              </div>

              {/* Messages Panel Workspace */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4 no-scrollbar">
                
                {chatMessages.length === 0 ? (
                  // Initial Chat Empty State
                  <div className="flex flex-col items-center justify-center h-full text-center p-6 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-cyan-500/5 border border-cyan-500/10 flex items-center justify-center text-cyan-400">
                      <Sparkles className="w-6 h-6 animate-pulse" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-200">Interactive Patient Assistant</h4>
                      <p className="text-[11px] text-slate-500 mt-1 max-w-[200px] leading-relaxed">
                        Ask any questions regarding specific lab values. The AI responses are strictly constrained to this report.
                      </p>
                    </div>
                  </div>
                ) : (
                  // Messages Render
                  chatMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`flex gap-3 max-w-[85%]
                        ${msg.sender === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}
                    >
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border
                        ${msg.sender === 'user' 
                          ? 'bg-slate-800 border-slate-700 text-cyan-400' 
                          : 'bg-gradient-to-tr from-cyan-500/10 to-emerald-500/10 border-cyan-500/20 text-cyan-400'}`}
                      >
                        {msg.sender === 'user' ? <User className="w-3.5 h-3.5" /> : <Activity className="w-3.5 h-3.5 animate-pulse" />}
                      </div>
                      
                      <div className={`rounded-2xl p-4 text-xs leading-relaxed shadow-sm
                        ${msg.sender === 'user'
                          ? 'bg-cyan-500/10 border border-cyan-500/20 text-slate-200 rounded-tr-none'
                          : 'bg-slate-900/80 border border-slate-850 text-slate-300 rounded-tl-none'}`}
                      >
                        {msg.message}
                      </div>
                    </div>
                  ))
                )}

                {/* Loading state rendering typing animation */}
                {isChatLoading && (
                  <div className="flex gap-3 max-w-[85%] mr-auto">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500/10 to-emerald-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                      <Activity className="w-3.5 h-3.5 animate-pulse" />
                    </div>
                    <div className="rounded-2xl p-4 bg-slate-900/80 border border-slate-850 rounded-tl-none flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-cyan-400 animate-bounce" style={{ animationDelay: '0ms' }}></span>
                      <span className="w-2 h-2 rounded-full bg-cyan-400 animate-bounce" style={{ animationDelay: '150ms' }}></span>
                      <span className="w-2 h-2 rounded-full bg-cyan-400 animate-bounce" style={{ animationDelay: '300ms' }}></span>
                    </div>
                  </div>
                )}
                
                <div ref={chatEndRef} />
              </div>

              {/* Chat Input Bar */}
              <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-800/80 bg-slate-900/20 shrink-0">
                <div className="relative">
                  <input
                    type="text"
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    disabled={isChatLoading || !selectedReportId}
                    placeholder={selectedReportId ? "Ask assistant about values..." : "Select report to begin chat"}
                    className="block w-full pl-4 pr-12 py-3 rounded-xl border border-slate-800 bg-slate-950/80 text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500 transition-all text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                  <button
                    type="submit"
                    disabled={!inputMessage.trim() || isChatLoading || !selectedReportId}
                    className="absolute inset-y-1 right-1 px-3 rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 text-white hover:from-cyan-600 hover:to-emerald-600 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-[0.93] flex items-center justify-center shadow-md shadow-cyan-500/10 hover:shadow-cyan-500/20"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>

            </section>

          </div>
        )}

      </main>

    </div>
  );
}

export default Dashboard;

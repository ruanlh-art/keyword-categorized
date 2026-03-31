import React, { useState, useMemo } from 'react';
import { useDropzone } from 'react-dropzone';
import { 
  Upload, 
  FileSpreadsheet, 
  BarChart3, 
  PieChart, 
  TrendingUp, 
  Globe, 
  Search,
  ChevronRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Download
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { parseGSCExcel } from './lib/excel';
import { classifyKeywords, KeywordData, ClassifiedKeyword } from './services/gemini';

type Period = '3months' | '1month' | '1week';

interface FileState {
  file: File | null;
  data: KeywordData[] | null;
  loading: boolean;
}

export default function App() {
  const [files, setFiles] = useState<Record<Period, FileState>>({
    '3months': { file: null, data: null, loading: false },
    '1month': { file: null, data: null, loading: false },
    '1week': { file: null, data: null, loading: false }
  });

  const [classifiedData, setClassifiedData] = useState<ClassifiedKeyword[] | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'seo-strategy' | 'categories' | 'intents'>('overview');

  const onDrop = async (period: Period, acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setFiles(prev => ({
      ...prev,
      [period]: { ...prev[period], file, loading: true }
    }));

    try {
      const data = await parseGSCExcel(file);
      setFiles(prev => ({
        ...prev,
        [period]: { ...prev[period], data, loading: false }
      }));
    } catch (error) {
      console.error(`解析 ${period} 文件出错:`, error);
      setFiles(prev => ({
        ...prev,
        [period]: { ...prev[period], loading: false }
      }));
    }
  };

  const handleProcess = async () => {
    const allKeywords: KeywordData[] = [];
    const seen = new Set<string>();
    
    ['1week', '1month', '3months'].forEach(p => {
      const data = files[p as Period].data;
      if (data) {
        data.forEach(k => {
          if (!seen.has(k.query.toLowerCase())) {
            seen.add(k.query.toLowerCase());
            allKeywords.push(k);
          }
        });
      }
    });

    if (allKeywords.length === 0) return;

    setIsProcessing(true);
    try {
      const sortedByClicks = [...allKeywords].sort((a, b) => b.clicks - a.clicks);
      const top10Candidates = allKeywords.filter(k => k.position <= 10 && k.impressions > 10);
      const sortedByCTR = [...top10Candidates].sort((a, b) => b.ctr - a.ctr);
      
      const coreKeywords = sortedByCTR.slice(0, 5); 
      const coreQueries = new Set(coreKeywords.map(k => k.query.toLowerCase()));
      
      const remainingTop10 = sortedByCTR.filter(k => !coreQueries.has(k.query.toLowerCase()));
      const opportunityKeywords = remainingTop10.reverse().slice(0, 5); 
      const opportunityQueries = new Set(opportunityKeywords.map(k => k.query.toLowerCase()));

      const growthKeywords = allKeywords.filter(k => 
        k.position > 10 && 
        k.position <= 30 && 
        k.impressions > 10 &&
        !coreQueries.has(k.query.toLowerCase()) &&
        !opportunityQueries.has(k.query.toLowerCase())
      );
      const growthQueries = new Set(growthKeywords.map(k => k.query.toLowerCase()));

      const longTailKeywords = allKeywords.filter(k => 
        k.impressions >= 5 &&
        !coreQueries.has(k.query.toLowerCase()) &&
        !opportunityQueries.has(k.query.toLowerCase()) &&
        !growthQueries.has(k.query.toLowerCase())
      );
      const longTailQueries = new Set(longTailKeywords.map(k => k.query.toLowerCase()));

      const topForAI = sortedByClicks.slice(0, 150);
      const aiResults = await classifyKeywords(topForAI);

      const finalResults = aiResults.map(k => {
        let seoCat: ClassifiedKeyword['seoCategory'] = undefined;
        const q = k.query.toLowerCase();
        
        if (coreQueries.has(q)) seoCat = "Core";
        else if (opportunityQueries.has(q)) seoCat = "Opportunity";
        else if (growthQueries.has(q)) seoCat = "Growth";
        else if (longTailQueries.has(q)) seoCat = "Long-tail";
        
        return { ...k, seoCategory: seoCat };
      });

      setClassifiedData(finalResults);
      setActiveTab('overview');
    } catch (error) {
      console.error("处理出错:", error);
    } finally {
      setIsProcessing(false);
    }
  };

  const stats = useMemo(() => {
    if (!classifiedData) return null;
    
    const byCategory: Record<string, number> = {};
    const byIntent: Record<string, number> = {};
    const byLanguage: Record<string, number> = { Portuguese: 0, Spanish: 0, Other: 0 };
    const bySeo: Record<string, number> = { Core: 0, Opportunity: 0, Growth: 0, "Long-tail": 0 };
    
    classifiedData.forEach(k => {
      byCategory[k.category] = (byCategory[k.category] || 0) + 1;
      byIntent[k.intent] = (byIntent[k.intent] || 0) + 1;
      byLanguage[k.language as keyof typeof byLanguage]++;
      if (k.seoCategory) bySeo[k.seoCategory]++;
    });

    return { byCategory, byIntent, byLanguage, bySeo };
  }, [classifiedData]);

  return (
    <div className="min-h-screen bg-[#F0F7FF] text-[#1A1A1A] font-sans">
      <header className="bg-white border-b border-[#D1E9FF] px-8 py-6 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="bg-[#00A3FF] p-2 rounded-lg">
              <BarChart3 className="text-white w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Filmora SEO 分析工具</h1>
              <p className="text-xs text-[#0077B6] font-medium uppercase tracking-wider">葡语 & 西语市场情报</p>
            </div>
          </div>
          
          {classifiedData && (
            <button 
              onClick={() => setClassifiedData(null)}
              className="text-sm font-medium text-[#6B7280] hover:text-[#00A3FF] transition-colors"
            >
              重置分析
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-8 py-10">
        {!classifiedData ? (
          <div className="space-y-10">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {(['3months', '1month', '1week'] as Period[]).map((period) => (
                <DropzoneBox 
                  key={period}
                  period={period}
                  state={files[period]}
                  onDrop={(files) => onDrop(period, files)}
                />
              ))}
            </div>

            <div className="flex flex-col items-center justify-center py-10 border-t border-[#D1E9FF]">
              <button
                onClick={handleProcess}
                disabled={isProcessing || !Object.values(files).some((f: FileState) => f.data)}
                className={cn(
                  "px-10 py-4 rounded-full font-bold text-lg transition-all flex items-center gap-3 shadow-lg",
                  isProcessing || !Object.values(files).some((f: FileState) => f.data)
                    ? "bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed"
                    : "bg-[#00A3FF] text-white hover:bg-[#0086D1] active:scale-95"
                )}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin" />
                    正在分析关键词...
                  </>
                ) : (
                  <>
                    <TrendingUp className="w-6 h-6" />
                    开始 SEO 智能分类
                  </>
                )}
              </button>
              <p className="mt-4 text-sm text-[#6B7280]">
                请上传至少一个 GSC Excel 文件以开始分析
              </p>
            </div>

            <div className="bg-white rounded-2xl p-8 border border-[#D1E9FF] shadow-sm">
              <h2 className="text-lg font-bold mb-4 flex items-center gap-2 text-[#00A3FF]">
                <AlertCircle className="w-5 h-5" />
                使用说明
              </h2>
              <ul className="space-y-3 text-[#4B5563] text-sm">
                <li className="flex gap-3">
                  <span className="bg-[#E0F2FF] text-[#00A3FF] w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-xs">1</span>
                  从 Google Search Console 导出您的关键词数据为 Excel。
                </li>
                <li className="flex gap-3">
                  <span className="bg-[#E0F2FF] text-[#00A3FF] w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-xs">2</span>
                  将 3个月、1个月和1周的文件分别上传到对应的位置。
                </li>
                <li className="flex gap-3">
                  <span className="bg-[#E0F2FF] text-[#00A3FF] w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-xs">3</span>
                  点击“开始 SEO 智能分类”，系统将按意图、主题和语言进行分类。
                </li>
              </ul>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex gap-1 bg-[#E0F2FF] p-1 rounded-xl w-fit">
              {(['overview', 'seo-strategy', 'categories', 'intents'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab as any)}
                  className={cn(
                    "px-6 py-2 rounded-lg text-sm font-bold transition-all",
                    activeTab === tab ? "bg-white shadow-sm text-[#00A3FF]" : "text-[#6B7280] hover:text-[#00A3FF]"
                  )}
                >
                  {tab === 'overview' ? '概览' : tab === 'seo-strategy' ? 'SEO 策略' : tab === 'categories' ? '主题分类' : '搜索意图'}
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                {activeTab === 'overview' && stats && (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 space-y-8">
                      <div className="grid grid-cols-3 gap-4">
                        <StatCard label="总关键词数" value={classifiedData.length} icon={<Search className="w-4 h-4" />} />
                        <StatCard label="葡萄牙语" value={stats.byLanguage.Portuguese} icon={<Globe className="w-4 h-4" />} />
                        <StatCard label="西班牙语" value={stats.byLanguage.Spanish} icon={<Globe className="w-4 h-4" />} />
                      </div>
                      
                      <div className="bg-white rounded-2xl border border-[#D1E9FF] overflow-hidden shadow-sm">
                        <div className="px-6 py-4 border-b border-[#D1E9FF] flex justify-between items-center">
                          <h3 className="font-bold">表现最佳关键词</h3>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-[#F0F7FF] text-[#6B7280] uppercase text-[10px] font-bold tracking-wider">
                              <tr>
                                <th className="px-6 py-3">关键词</th>
                                <th className="px-6 py-3">SEO 分类</th>
                                <th className="px-6 py-3">意图</th>
                                <th className="px-6 py-3 text-right">点击量</th>
                                <th className="px-6 py-3 text-right">排名</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#D1E9FF]">
                              {classifiedData.slice(0, 10).map((k, i) => (
                                <tr key={i} className="hover:bg-[#F0F7FF] transition-colors">
                                  <td className="px-6 py-4 font-medium">{k.query}</td>
                                  <td className="px-6 py-4">
                                    {k.seoCategory && <SEOBadge category={k.seoCategory} />}
                                  </td>
                                  <td className="px-6 py-4">
                                    <IntentBadge intent={k.intent} />
                                  </td>
                                  <td className="px-6 py-4 text-right font-mono">{k.clicks}</td>
                                  <td className="px-6 py-4 text-right font-mono">{k.position.toFixed(1)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-8">
                      <div className="bg-white rounded-2xl p-6 border border-[#D1E9FF] shadow-sm">
                        <h3 className="font-bold mb-6 flex items-center gap-2 text-[#00A3FF]">
                          <PieChart className="w-4 h-4" />
                          市场分布
                        </h3>
                        <div className="space-y-4">
                          <MarketRow label="葡萄牙语" count={stats.byLanguage.Portuguese} total={classifiedData.length} color="bg-[#00A3FF]" />
                          <MarketRow label="西班牙语" count={stats.byLanguage.Spanish} total={classifiedData.length} color="bg-[#00D2FF]" />
                          <MarketRow label="其他" count={stats.byLanguage.Other} total={classifiedData.length} color="bg-[#E5E7EB]" />
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl p-6 border border-[#D1E9FF] shadow-sm">
                        <h3 className="font-bold mb-6 flex items-center gap-2 text-[#00A3FF]">
                          <BarChart3 className="w-4 h-4" />
                          意图分布
                        </h3>
                        <div className="space-y-4">
                          {Object.entries(stats.byIntent).map(([intent, count]) => (
                            <div key={intent} className="flex justify-between items-center">
                              <IntentBadge intent={intent as any} />
                              <span className="font-mono text-xs font-bold">{count}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'seo-strategy' && (
                  <div className="space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <SEOStrategyCard 
                        title="类别一：核心关键词 (Core)"
                        description="排名前10，高CTR。当前页面的主要流量来源。"
                        action="行动：内容匹配度维护与强化"
                        keywords={classifiedData.filter(k => k.seoCategory === 'Core')}
                        color="border-[#10B981]"
                        badgeColor="bg-green-100 text-green-700"
                      />
                      <SEOStrategyCard 
                        title="类别二：高展示机会词 (Opportunity)"
                        description="排名前10，低CTR。优化后可显著提高点击量。"
                        action="行动：优化标题/元描述 (Meta) 提高点击率"
                        keywords={classifiedData.filter(k => k.seoCategory === 'Opportunity')}
                        color="border-[#F59E0B]"
                        badgeColor="bg-orange-100 text-orange-700"
                      />
                      <SEOStrategyCard 
                        title="类别三：待提升关键词 (Growth)"
                        description="排名10-30，有展现基础。提升排名可获爆发增长。"
                        action="行动：优化内容匹配度与获取内链"
                        keywords={classifiedData.filter(k => k.seoCategory === 'Growth')}
                        color="border-[#00A3FF]"
                        badgeColor="bg-blue-100 text-blue-700"
                      />
                      <SEOStrategyCard 
                        title="类别四：低流量长尾词 (Long-tail)"
                        description="低展示量长尾词。作为内容扩展参考。"
                        action="行动：内容扩展参考"
                        keywords={classifiedData.filter(k => k.seoCategory === 'Long-tail')}
                        color="border-[#9CA3AF]"
                        badgeColor="bg-gray-100 text-gray-700"
                      />
                    </div>
                  </div>
                )}

                {activeTab === 'categories' && stats && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {(Object.entries(stats.byCategory) as [string, number][]).sort((a, b) => b[1] - a[1]).map(([cat, count]) => (
                      <div key={cat} className="bg-white p-6 rounded-2xl border border-[#D1E9FF] shadow-sm hover:border-[#00A3FF] transition-all group">
                        <div className="flex justify-between items-start mb-4">
                          <h4 className="font-bold text-lg group-hover:text-[#00A3FF] transition-colors">{cat}</h4>
                          <span className="bg-[#F0F7FF] text-[#00A3FF] px-3 py-1 rounded-full text-xs font-bold">{count} 关键词</span>
                        </div>
                        <div className="space-y-2">
                          {classifiedData
                            .filter(k => k.category === cat)
                            .slice(0, 5)
                            .map((k, i) => (
                              <div key={i} className="flex justify-between text-xs text-[#6B7280]">
                                <span>{k.query}</span>
                                <span className="font-mono">{k.clicks} 点击</span>
                              </div>
                            ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'intents' && (
                  <div className="space-y-8">
                    {['Informational', 'Transactional', 'Navigational', 'Commercial'].map((intent) => {
                      const items = classifiedData.filter(k => k.intent === intent);
                      if (items.length === 0) return null;
                      return (
                        <div key={intent} className="bg-white rounded-2xl border border-[#D1E9FF] overflow-hidden shadow-sm">
                          <div className="px-6 py-4 bg-[#F0F7FF] border-b border-[#D1E9FF] flex justify-between items-center">
                            <div className="flex items-center gap-3">
                              <IntentBadge intent={intent as any} />
                              <span className="text-sm font-bold text-[#6B7280]">{items.length} 关键词</span>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 p-6">
                            {items.slice(0, 12).map((k, i) => (
                              <div key={i} className="p-3 rounded-lg bg-[#F9FBFF] border border-transparent hover:border-[#00A3FF] transition-all">
                                <p className="text-sm font-medium truncate mb-1">{k.query}</p>
                                <div className="flex justify-between text-[10px] text-[#9CA3AF] font-bold">
                                  <span>{k.category}</span>
                                  <span>{k.clicks} 点击</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        )}
      </main>
    </div>
  );
}

function SEOStrategyCard({ title, description, action, keywords, color, badgeColor }: { 
  title: string, 
  description: string, 
  action: string, 
  keywords: ClassifiedKeyword[],
  color: string,
  badgeColor: string
}) {
  return (
    <div className={cn("bg-white rounded-2xl border-l-4 p-6 shadow-sm flex flex-col h-full", color)}>
      <h3 className="font-bold text-lg mb-2">{title}</h3>
      <p className="text-sm text-[#6B7280] mb-4">{description}</p>
      <div className={cn("px-3 py-2 rounded-lg text-xs font-bold mb-6", badgeColor)}>
        {action}
      </div>
      
      <div className="flex-grow space-y-3">
        <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">核心关键词</h4>
        {keywords.length > 0 ? (
          keywords.slice(0, 5).map((k, i) => (
            <div key={i} className="flex justify-between items-center text-sm border-b border-[#F3F4F6] pb-2">
              <span className="font-medium truncate max-w-[150px]">{k.query}</span>
              <div className="flex gap-3 font-mono text-[10px] text-[#6B7280]">
                <span>{k.clicks} 点击</span>
                <span>{k.ctr.toFixed(1)}%</span>
              </div>
            </div>
          ))
        ) : (
          <p className="text-xs italic text-[#9CA3AF]">该类别下暂无关键词</p>
        )}
      </div>
      
      {keywords.length > 5 && (
        <button className="mt-4 text-[10px] font-bold text-[#00A3FF] flex items-center gap-1">
          查看全部 {keywords.length} 个 <ChevronRight className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

function SEOBadge({ category }: { category: ClassifiedKeyword['seoCategory'] }) {
  const labels = {
    Core: "核心",
    Opportunity: "机会",
    Growth: "待提升",
    "Long-tail": "长尾"
  };
  const colors = {
    Core: "bg-green-100 text-green-700",
    Opportunity: "bg-orange-100 text-orange-700",
    Growth: "bg-blue-100 text-blue-700",
    "Long-tail": "bg-gray-100 text-gray-700"
  };
  return (
    <span className={cn("px-2 py-0.5 rounded text-[10px] font-bold uppercase", colors[category!] || "bg-gray-100 text-gray-700")}>
      {labels[category!] || category}
    </span>
  );
}

function DropzoneBox({ period, state, onDrop }: { period: Period, state: FileState, onDrop: (files: File[]) => void | Promise<void>, key?: React.Key }) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
    onDrop,
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls']
    },
    multiple: false
  } as any);

  const labels = {
    '3months': '过去 3 个月',
    '1month': '过去 1 个月',
    '1week': '过去 1 周'
  };

  return (
    <div 
      {...getRootProps()} 
      className={cn(
        "relative h-48 rounded-2xl border-2 border-dashed transition-all cursor-pointer flex flex-col items-center justify-center p-6 text-center",
        isDragActive ? "border-[#00A3FF] bg-[#E0F2FF]" : "border-[#D1E9FF] hover:border-[#00A3FF] bg-white",
        state.file && "border-solid border-[#10B981] bg-[#F0FFF4]"
      )}
    >
      <input {...getInputProps()} />
      
      {state.loading ? (
        <Loader2 className="w-8 h-8 text-[#00A3FF] animate-spin mb-3" />
      ) : state.file ? (
        <CheckCircle2 className="w-8 h-8 text-[#10B981] mb-3" />
      ) : (
        <FileSpreadsheet className={cn("w-8 h-8 mb-3", isDragActive ? "text-[#00A3FF]" : "text-[#9CA3AF]")} />
      )}

      <h3 className="font-bold text-sm mb-1">{labels[period]}</h3>
      
      {state.file ? (
        <p className="text-xs text-[#10B981] font-medium truncate max-w-full px-4">
          {state.file.name}
        </p>
      ) : (
        <p className="text-xs text-[#6B7280]">
          {isDragActive ? "拖拽文件到此处" : "点击或拖拽 GSC Excel"}
        </p>
      )}

      {state.data && (
        <div className="absolute top-3 right-3 bg-[#00A3FF] text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
          {state.data.length} 词
        </div>
      )}
    </div>
  );
}

function IntentBadge({ intent }: { intent: ClassifiedKeyword['intent'] }) {
  const labels = {
    Informational: "信息型",
    Transactional: "交易型",
    Navigational: "导航型",
    Commercial: "商业型"
  };
  const colors = {
    Informational: "bg-blue-100 text-blue-700",
    Transactional: "bg-green-100 text-green-700",
    Navigational: "bg-purple-100 text-purple-700",
    Commercial: "bg-orange-100 text-orange-700"
  };
  return (
    <span className={cn("px-2 py-0.5 rounded text-[10px] font-bold uppercase", colors[intent] || "bg-gray-100 text-gray-700")}>
      {labels[intent] || intent}
    </span>
  );
}

function StatCard({ label, value, icon }: { label: string, value: number | string, icon: React.ReactNode }) {
  return (
    <div className="bg-white p-6 rounded-2xl border border-[#D1E9FF] shadow-sm">
      <div className="flex items-center gap-2 text-[#6B7280] mb-2">
        {icon}
        <span className="text-xs font-bold uppercase tracking-wider">{label}</span>
      </div>
      <div className="text-2xl font-bold tracking-tight">{value}</div>
    </div>
  );
}

function MarketRow({ label, count, total, color }: { label: string, count: number, total: number, color: string }) {
  const percentage = total > 0 ? (count / total) * 100 : 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs font-bold">
        <span>{label}</span>
        <span className="text-[#6B7280]">{count} ({percentage.toFixed(1)}%)</span>
      </div>
      <div className="h-1.5 w-full bg-[#F3F4F6] rounded-full overflow-hidden">
        <div 
          className={cn("h-full transition-all duration-500", color)} 
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

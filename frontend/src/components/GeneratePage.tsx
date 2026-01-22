import { useState, useEffect } from 'react';
import { api } from '../api';
import type { MappingFile, TemplateFile } from '../types';

interface GeneratedData {
  columns: string[];
  data: Record<string, string>[];
}

interface PropagationRuleData {
  name: string;
  templateName: string;
  columnRules: Record<string, string>;
}

export function GeneratePage() {
  const [templates, setTemplates] = useState<TemplateFile[]>([]);
  const [mappings, setMappings] = useState<MappingFile[]>([]);
  const [template, setTemplate] = useState('');
  const [mapping, setMapping] = useState('');
  const [templateColumns, setTemplateColumns] = useState<string[]>([]);
  const [templateData, setTemplateData] = useState<Record<string, string>[]>([]);
  const [mappingColumns, setMappingColumns] = useState<string[]>([]);
  const [mappingData, setMappingData] = useState<Record<string, string>[]>([]);
  const [selectedColumn, setSelectedColumn] = useState('');
  const [codePattern, setCodePattern] = useState('');
  const [xStart, setXStart] = useState('');
  const [xEnd, setXEnd] = useState('');
  const [xPadding, setXPadding] = useState('');
  const [yStart, setYStart] = useState('');
  const [yEnd, setYEnd] = useState('');
  const [yPadding, setYPadding] = useState('');
  const [result, setResult] = useState<GeneratedData | null>(null);
  const [loading, setLoading] = useState(false);
  const [propagationRules, setPropagationRules] = useState<PropagationRuleData[]>([]);
  const [selectedPropagation, setSelectedPropagation] = useState('');
  const [currentPropagationRules, setCurrentPropagationRules] = useState<Record<string, string>>({});

  useEffect(() => {
    api.getTemplates().then(setTemplates);
    api.getMappings().then(setMappings);
  }, []);

  // 当选择模板时，获取模板的列信息和数据，以及对应的传播规则
  const handleTemplateChange = async (templateName: string) => {
    setTemplate(templateName);
    setTemplateColumns([]);
    setTemplateData([]);
    setSelectedColumn('');
    setPropagationRules([]);
    setSelectedPropagation('');
    setCurrentPropagationRules({});
    if (templateName) {
      try {
        const data = await api.getTemplate(templateName);
        setTemplateColumns(data.columns || []);
        setTemplateData(data.data || []);
        // 获取该模板对应的传播规则
        const rules = await api.getPropagationRulesByTemplate(templateName);
        setPropagationRules(rules);
      } catch (err) {
        console.error('获取模板列失败', err);
      }
    }
  };

  // 当选择映射表时，获取映射表的数据
  const handleMappingChange = async (mappingName: string) => {
    setMapping(mappingName);
    setMappingColumns([]);
    setMappingData([]);
    if (mappingName) {
      try {
        const data = await api.getMapping(mappingName);
        setMappingColumns(data.columns || []);
        setMappingData(data.data || []);
      } catch (err) {
        console.error('获取映射表失败', err);
      }
    }
  };

  // 当选择传播规则时，加载规则配置
  const handlePropagationChange = (ruleName: string) => {
    setSelectedPropagation(ruleName);
    if (ruleName) {
      const rule = propagationRules.find(r => r.name === ruleName);
      if (rule) {
        setCurrentPropagationRules(rule.columnRules || {});
      }
    } else {
      setCurrentPropagationRules({});
    }
  };

  // 生成范围数组 (支持补零)
  const generateRange = (start: string, end: string, padding: string = ''): string[] => {
    if (!start && !end) return [''];
    if (!start) return [end];
    if (!end) return [start];

    const padNum = parseInt(padding) || 0;
    const padValue = (val: number) => padNum > 0 ? String(val).padStart(padNum, '0') : String(val);

    const startNum = parseInt(start);
    const endNum = parseInt(end);

    if (!isNaN(startNum) && !isNaN(endNum)) {
      const result: string[] = [];
      const step = startNum <= endNum ? 1 : -1;
      for (let i = startNum; step > 0 ? i <= endNum : i >= endNum; i += step) {
        result.push(padValue(i));
      }
      return result;
    }

    if (start.length === 1 && end.length === 1) {
      const startCode = start.charCodeAt(0);
      const endCode = end.charCodeAt(0);
      const result: string[] = [];
      const step = startCode <= endCode ? 1 : -1;
      for (let i = startCode; step > 0 ? i <= endCode : i >= endCode; i += step) {
        result.push(String.fromCharCode(i));
      }
      return result;
    }

    return [start, end];
  };

  // 前端生成数据
  const handleGenerate = () => {
    if (!template) {
      alert('请选择模板');
      return;
    }
    if (!selectedColumn) {
      alert('请选择编码列');
      return;
    }
    if (!codePattern) {
      alert('请输入编码规则');
      return;
    }

    setLoading(true);

    const xValues = generateRange(xStart, xEnd, xPadding);
    const yValues = generateRange(yStart, yEnd, yPadding);
    // 映射表数据作为Z维度，如果没有选择映射表则使用空数组占位
    const zValues = mappingData.length > 0 ? mappingData : [{}];

    const generatedRows: Record<string, string>[] = [];

    // 替换基础占位符的辅助函数 (X, Y, Z1, Z2...)
    const replaceBasicPlaceholders = (pattern: string, x: string, y: string, zRow: Record<string, string>) => {
      let result = pattern
        .replace(/\{X\}/g, x)
        .replace(/\{Y\}/g, y);
      // 替换 {Z1}, {Z2}... 占位符 (映射表按列顺序)
      mappingColumns.forEach((col, idx) => {
        const zValue = zRow[col] || '';
        result = result.replace(new RegExp(`\\{Z${idx + 1}\\}`, 'g'), zValue);
      });
      // 同时支持 {映射表列名} 的写法
      Object.entries(zRow).forEach(([col, val]) => {
        result = result.replace(new RegExp(`\\{${col}\\}`, 'g'), val || '');
      });
      return result;
    };

    // 替换列引用占位符的辅助函数 {列名}
    const replaceColumnReferences = (pattern: string, row: Record<string, string>) => {
      let result = pattern;
      templateColumns.forEach(col => {
        if (row[col] !== undefined) {
          result = result.replace(new RegExp(`\\{${col}\\}`, 'g'), row[col]);
        }
      });
      return result;
    };

    // 应用传播规则的辅助函数
    const applyPropagationRules = (row: Record<string, string>, x: string, y: string, zRow: Record<string, string>) => {
      // 第一步: 应用编码列规则 (先处理，因为其他列可能引用它)
      row[selectedColumn] = replaceBasicPlaceholders(codePattern, x, y, zRow);

      // 第二步: 应用传播规则中其他列的基础占位符
      Object.entries(currentPropagationRules).forEach(([col, colPattern]) => {
        if (col !== selectedColumn && colPattern) {
          row[col] = replaceBasicPlaceholders(colPattern, x, y, zRow);
        }
      });

      // 第三步: 多轮处理列引用，直到没有变化 (处理依赖关系)
      let hasChanges = true;
      let maxIterations = 10; // 防止无限循环
      while (hasChanges && maxIterations > 0) {
        hasChanges = false;
        maxIterations--;

        Object.entries(currentPropagationRules).forEach(([col, colPattern]) => {
          if (col !== selectedColumn && colPattern) {
            const oldVal = row[col];
            row[col] = replaceColumnReferences(row[col], row);
            if (row[col] !== oldVal) {
              hasChanges = true;
            }
          }
        });
      }
    };

    // 如果模板有数据行，则遍历每一行
    if (templateData.length > 0) {
      templateData.forEach(row => {
        xValues.forEach(x => {
          yValues.forEach(y => {
            zValues.forEach(z => {
              const newRow = { ...row };
              applyPropagationRules(newRow, x, y, z);
              generatedRows.push(newRow);
            });
          });
        });
      });
    } else {
      // 如果模板没有数据行，直接根据X×Y×Z生成新行
      xValues.forEach(x => {
        yValues.forEach(y => {
          zValues.forEach(z => {
            const newRow: Record<string, string> = {};
            // 初始化所有列为空
            templateColumns.forEach(col => {
              newRow[col] = '';
            });
            applyPropagationRules(newRow, x, y, z);
            generatedRows.push(newRow);
          });
        });
      });
    }

    setResult({
      columns: templateColumns,
      data: generatedRows
    });
    setLoading(false);
  };

  const handleExport = async () => {
    if (!result) return;
    const blob = await api.exportData(result.data, result.columns);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'generated_data.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  };

  // 预览生成的值
  const xPreview = generateRange(xStart, xEnd, xPadding);
  const yPreview = generateRange(yStart, yEnd, yPadding);

  return (
    <div className="p-6 h-full">
      <h2 className="text-2xl font-bold mb-6">数据生成</h2>

      {/* 主内容区与帮助面板并排 */}
      <div className="flex gap-6">
        {/* 左侧配置区 */}
        <div className="flex-1 min-w-0 flex flex-col gap-6">
          {/* 配置卡片 */}
          <div className="bg-white rounded-xl shadow-sm border p-6">
            <div className="grid grid-cols-2 gap-6 mb-6">
              <div>
                <label className="block text-sm font-medium mb-2 text-gray-700">选择模板</label>
                <select
                  value={template}
                  onChange={e => handleTemplateChange(e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                >
                  <option value="">请选择模板</option>
                  {templates.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}
                </select>
                {templateData.length > 0 && (
                  <p className="mt-1 text-xs text-gray-500">模板共 {templateData.length} 行数据</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-2 text-gray-700">选择映射表</label>
                <select
                  value={mapping}
                  onChange={e => handleMappingChange(e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                >
                  <option value="">请选择映射表</option>
                  {mappings.map(m => <option key={m.name} value={m.name}>{m.name}</option>)}
                </select>
              </div>
            </div>

            {/* 编码列、编码规则、传播规则 */}
            <div className="flex gap-4 items-start">
              <div className="w-1/4">
                <label className="block text-sm font-medium mb-2 text-gray-700">编码列</label>
                <select
                  value={selectedColumn}
                  onChange={e => setSelectedColumn(e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-lg bg-white h-[48px] focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  disabled={!template}
                >
                  <option value="">请选择列</option>
                  {templateColumns.map(col => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-sm font-medium mb-2 text-gray-700">编码规则</label>
                <input
                  value={codePattern}
                  onChange={e => setCodePattern(e.target.value)}
                  placeholder="例如: DD_YJ_S_WBC10_{X}_{Y}"
                  className="w-full p-3 border border-gray-200 rounded-lg h-[48px] focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>
              <div className="w-1/4">
                <label className="block text-sm font-medium mb-2 text-gray-700">传播规则</label>
                <select
                  value={selectedPropagation}
                  onChange={e => handlePropagationChange(e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-lg bg-white h-[48px] focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  disabled={!template || propagationRules.length === 0}
                >
                  <option value="">不使用传播规则</option>
                  {propagationRules.map(rule => (
                    <option key={rule.name} value={rule.name}>{rule.name}</option>
                  ))}
                </select>
                {propagationRules.length === 0 && template && (
                  <p className="mt-1 text-xs text-gray-400">该模板暂无传播规则</p>
                )}
              </div>
            </div>
          </div>

          {/* X × Y × Z 生成规则 */}
          <div className="bg-white rounded-xl shadow-sm border p-6">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">生成规则配置</h3>
            <div className="flex items-start gap-3">
              {/* X 生成规则 */}
              <div className="flex-1 p-4 bg-gradient-to-br from-blue-50 to-blue-100/50 rounded-xl border border-blue-200 h-[140px]">
                <label className="block text-sm font-semibold mb-3 text-blue-700">X 生成规则</label>
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <label className="block text-xs text-gray-500 mb-1">起始值</label>
                    <input
                      value={xStart}
                      onChange={e => setXStart(e.target.value)}
                      placeholder="1"
                      className="w-full p-2 border border-blue-200 rounded-lg text-center text-sm bg-white focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                  <span className="text-blue-300 mt-5 text-lg">→</span>
                  <div className="flex-1">
                    <label className="block text-xs text-gray-500 mb-1">结束值</label>
                    <input
                      value={xEnd}
                      onChange={e => setXEnd(e.target.value)}
                      placeholder="10"
                      className="w-full p-2 border border-blue-200 rounded-lg text-center text-sm bg-white focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                  <div className="w-14">
                    <label className="block text-xs text-gray-500 mb-1">补零位</label>
                    <input
                      value={xPadding}
                      onChange={e => setXPadding(e.target.value)}
                      placeholder="0"
                      className="w-full p-2 border border-blue-200 rounded-lg text-center text-sm bg-white focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                </div>
              </div>

              {/* 交叉符号 */}
              <div className="flex flex-col items-center justify-center pt-10">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-100 to-orange-200 border-2 border-orange-300 flex items-center justify-center shadow-sm">
                  <span className="text-xl text-orange-600 font-bold">×</span>
                </div>
              </div>

              {/* Y 生成规则 */}
              <div className="flex-1 p-4 bg-gradient-to-br from-green-50 to-green-100/50 rounded-xl border border-green-200 h-[140px]">
                <label className="block text-sm font-semibold mb-3 text-green-700">Y 生成规则</label>
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <label className="block text-xs text-gray-500 mb-1">起始值</label>
                    <input
                      value={yStart}
                      onChange={e => setYStart(e.target.value)}
                      placeholder="1"
                      className="w-full p-2 border border-green-200 rounded-lg text-center text-sm bg-white focus:ring-2 focus:ring-green-400"
                    />
                  </div>
                  <span className="text-green-300 mt-5 text-lg">→</span>
                  <div className="flex-1">
                    <label className="block text-xs text-gray-500 mb-1">结束值</label>
                    <input
                      value={yEnd}
                      onChange={e => setYEnd(e.target.value)}
                      placeholder="10"
                      className="w-full p-2 border border-green-200 rounded-lg text-center text-sm bg-white focus:ring-2 focus:ring-green-400"
                    />
                  </div>
                  <div className="w-14">
                    <label className="block text-xs text-gray-500 mb-1">补零位</label>
                    <input
                      value={yPadding}
                      onChange={e => setYPadding(e.target.value)}
                      placeholder="0"
                      className="w-full p-2 border border-green-200 rounded-lg text-center text-sm bg-white focus:ring-2 focus:ring-green-400"
                    />
                  </div>
                </div>
              </div>

              {/* 交叉符号 */}
              <div className="flex flex-col items-center justify-center pt-10">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-100 to-orange-200 border-2 border-orange-300 flex items-center justify-center shadow-sm">
                  <span className="text-xl text-orange-600 font-bold">×</span>
                </div>
              </div>

              {/* Z 映射表规则 */}
              <div className="flex-1 p-4 bg-gradient-to-br from-purple-50 to-purple-100/50 rounded-xl border border-purple-200 h-[140px] overflow-auto">
                <label className="block text-sm font-semibold mb-2 text-purple-700">Z 映射表规则</label>
                <div>
                  {mapping && mappingColumns.length > 0 ? (
                    <div className="text-left text-sm space-y-1">
                      {mappingColumns.map((col, idx) => (
                        <p key={col} className="text-purple-700">
                          <code className="bg-purple-200/60 px-1.5 py-0.5 rounded text-xs font-mono">{`{Z${idx + 1}}`}</code>
                          <span className="text-gray-400 mx-1">=</span>
                          <span className="text-purple-600 text-xs">{col}</span>
                        </p>
                      ))}
                      <p className="text-xs text-purple-500 mt-2">共 {mappingData.length} 行</p>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 text-center mt-4">请先选择映射表</p>
                  )}
                </div>
              </div>
            </div>

            {/* 生成数量预览 */}
            <div className="mt-4 p-4 bg-gradient-to-r from-gray-50 to-gray-100 rounded-xl text-center text-sm text-gray-600 border border-gray-200">
              <span className="text-gray-500">交叉生成:</span>
              <span className={`mx-2 px-2 py-1 rounded font-medium ${xPreview.length > 1 ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-400'}`}>
                {xPreview.length > 1 ? xPreview.length : 'X'}
              </span>
              <span className="text-orange-500 font-bold">×</span>
              <span className={`mx-2 px-2 py-1 rounded font-medium ${yPreview.length > 1 ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                {yPreview.length > 1 ? yPreview.length : 'Y'}
              </span>
              <span className="text-orange-500 font-bold">×</span>
              <span className={`mx-2 px-2 py-1 rounded font-medium ${mappingData.length > 0 ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-400'}`}>
                {mappingData.length > 0 ? mappingData.length : 'Z'}
              </span>
              <span className="mx-2">=</span>
              {(xPreview.length > 1 || yPreview.length > 1 || mappingData.length > 0) ? (
                <>
                  <span className="px-3 py-1 bg-gray-200 text-gray-800 rounded-lg font-bold">
                    {xPreview.length * yPreview.length * (mappingData.length || 1)}
                  </span>
                  <span className="ml-1 text-gray-500">种组合</span>
                </>
              ) : (
                <span className="px-3 py-1 bg-gray-100 text-gray-400 rounded-lg">?</span>
              )}
              {templateData.length > 0 && (xPreview.length > 1 || yPreview.length > 1 || mappingData.length > 0) && (
                <span className="ml-4 text-gray-500">
                  × {templateData.length} 行模板 =
                  <span className="ml-2 px-3 py-1 bg-blue-500 text-white rounded-lg font-bold">{xPreview.length * yPreview.length * (mappingData.length || 1) * templateData.length}</span>
                  <span className="ml-1">条数据</span>
                </span>
              )}
            </div>
          </div>

          {/* 操作按钮 */}
          <div className="flex gap-4">
            <button
              onClick={handleGenerate}
              disabled={loading}
              className="px-8 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 disabled:opacity-50 font-medium shadow-lg shadow-blue-500/25 transition-all hover:shadow-xl hover:shadow-blue-500/30"
            >
              {loading ? '生成中...' : '生成预览'}
            </button>
            {result && (
              <button
                onClick={handleExport}
                className="px-8 py-3 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-xl hover:from-green-700 hover:to-green-800 font-medium shadow-lg shadow-green-500/25 transition-all hover:shadow-xl hover:shadow-green-500/30"
              >
                导出Excel
              </button>
            )}
          </div>
        </div>

        {/* 右侧帮助面板 */}
        <div className="w-72 flex-shrink-0">
          <div className="bg-white rounded-xl shadow-sm border p-5 h-full flex flex-col">
            <h3 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
              <span className="w-6 h-6 bg-blue-100 rounded-lg flex items-center justify-center text-blue-600 text-xs">?</span>
              使用帮助
            </h3>

            <div className="space-y-4 text-sm flex-1">
              <div>
                <p className="font-medium text-gray-700 mb-2">可用占位符</p>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <code className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-mono">{'{X}'}</code>
                    <span className="text-gray-500 text-xs">X轴生成值</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="px-2 py-0.5 bg-green-100 text-green-700 rounded text-xs font-mono">{'{Y}'}</code>
                    <span className="text-gray-500 text-xs">Y轴生成值</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded text-xs font-mono">{'{Z1}'}</code>
                    <span className="text-gray-500 text-xs">映射表第1列</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded text-xs font-mono">{'{Z2}'}</code>
                    <span className="text-gray-500 text-xs">映射表第2列...</span>
                  </div>
                </div>
              </div>

              <div className="border-t pt-4">
                <p className="font-medium text-gray-700 mb-2">补零位说明</p>
                <p className="text-xs text-gray-500 leading-relaxed">
                  设置补零位数后，生成的数字会自动补零。例如补零位设为2，则 1 → 01，9 → 09。
                </p>
              </div>

              <div className="border-t pt-4">
                <p className="font-medium text-gray-700 mb-2">生成示例</p>
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-600 font-mono mb-1">DD_YJ_{'{X}'}_{'{Y}'}</p>
                  <p className="text-xs text-gray-400">X: 1→3, Y: A→B</p>
                  <p className="text-xs text-gray-500 mt-2">生成结果:</p>
                  <p className="text-xs text-blue-600 font-mono">DD_YJ_1_A, DD_YJ_1_B,</p>
                  <p className="text-xs text-blue-600 font-mono">DD_YJ_2_A, DD_YJ_2_B,</p>
                  <p className="text-xs text-blue-600 font-mono">DD_YJ_3_A, DD_YJ_3_B</p>
                </div>
              </div>

              <div className="border-t pt-4">
                <p className="font-medium text-gray-700 mb-2">传播规则</p>
                <p className="text-xs text-gray-500 leading-relaxed">
                  传播规则可以让其他列根据编码列自动填充。支持使用 {'{列名}'} 引用其他列的值。
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 结果预览 */}
      {result && (
        <div className="mt-6 bg-white rounded-xl shadow-sm border overflow-hidden">
          <div className="px-6 py-4 bg-gradient-to-r from-slate-50 to-slate-100 border-b">
            <h3 className="text-lg font-semibold text-gray-800">
              预览结果
              <span className="ml-2 px-2 py-1 bg-blue-100 text-blue-700 text-sm rounded-lg">{result.data.length} 条数据</span>
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  {result.columns.map(col => (
                    <th
                      key={col}
                      className={`px-4 py-3 text-left font-medium text-gray-600 ${col === selectedColumn ? 'bg-blue-100 text-blue-800' : ''}`}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {result.data.slice(0, 100).map((row, i) => (
                  <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                    {result.columns.map(col => (
                      <td
                        key={col}
                        className={`px-4 py-2.5 ${col === selectedColumn ? 'bg-blue-50/50 text-blue-700 font-medium' : 'text-gray-600'}`}
                      >
                        {row[col]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.data.length > 100 && (
            <div className="px-6 py-3 bg-gray-50 border-t text-sm text-gray-500">
              显示前100条，共 {result.data.length} 条
            </div>
          )}
        </div>
      )}
    </div>
  );
}

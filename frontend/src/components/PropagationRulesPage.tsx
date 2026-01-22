import { useState, useEffect } from 'react';
import { api } from '../api';
import type { PropagationRuleFile, TemplateFile } from '../types';

interface PropagationRuleData {
  name: string;
  templateName: string;
  columnRules: Record<string, string>;
}

interface ToastState {
  show: boolean;
  message: string;
  type: 'success' | 'error';
}

interface ConfirmDialogState {
  show: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
}

export function PropagationRulesPage() {
  const [rules, setRules] = useState<PropagationRuleFile[]>([]);
  const [templates, setTemplates] = useState<TemplateFile[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [ruleData, setRuleData] = useState<PropagationRuleData | null>(null);
  const [templateColumns, setTemplateColumns] = useState<string[]>([]);
  const [isNewRule, setIsNewRule] = useState(false);
  const [editedName, setEditedName] = useState('');
  const [toast, setToast] = useState<ToastState>({ show: false, message: '', type: 'success' });
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({ show: false, title: '', message: '', onConfirm: () => {} });

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast(prev => ({ ...prev, show: false })), 2500);
  };

  const loadRules = () => api.getPropagationRules().then(setRules);

  useEffect(() => {
    loadRules();
    api.getTemplates().then(setTemplates);
  }, []);

  const openRule = async (name: string) => {
    setIsNewRule(false);
    setCurrent(name);
    setEditedName(name);
    const data = await api.getPropagationRule(name);
    setRuleData(data);
    if (data.templateName) {
      const templateData = await api.getTemplate(data.templateName);
      setTemplateColumns(templateData.columns || []);
    } else {
      setTemplateColumns([]);
    }
  };

  const handleDelete = async (name: string) => {
    setConfirmDialog({
      show: true,
      title: '删除确认',
      message: `确定删除传播规则 "${name}"?`,
      onConfirm: async () => {
        await api.deletePropagationRule(name);
        loadRules();
        if (current === name) {
          setCurrent(null);
          setRuleData(null);
        }
        setConfirmDialog(prev => ({ ...prev, show: false }));
        showToast('删除成功!');
      }
    });
  };

  const handleCreateNew = () => {
    setIsNewRule(true);
    setCurrent(null);
    setEditedName('');
    setRuleData({
      name: '',
      templateName: '',
      columnRules: {}
    });
    setTemplateColumns([]);
  };

  const handleTemplateChange = async (templateName: string) => {
    if (!ruleData) return;
    setRuleData({ ...ruleData, templateName, columnRules: {} });
    if (templateName) {
      const templateData = await api.getTemplate(templateName);
      setTemplateColumns(templateData.columns || []);
    } else {
      setTemplateColumns([]);
    }
  };

  const updateColumnRule = (col: string, value: string) => {
    if (!ruleData) return;
    setRuleData({
      ...ruleData,
      columnRules: { ...ruleData.columnRules, [col]: value }
    });
  };

  const handleSave = async () => {
    if (!ruleData) return;

    const trimmedName = editedName.trim();
    if (!trimmedName) {
      showToast('请输入规则名称', 'error');
      return;
    }

    if (isNewRule) {
      // 新建规则
      if (rules.some(r => r.name === trimmedName)) {
        showToast('该规则名称已存在，请使用其他名称', 'error');
        return;
      }
      await api.createPropagationRule(trimmedName, ruleData.templateName);
      await api.savePropagationRule(trimmedName, ruleData.templateName, ruleData.columnRules);
      setIsNewRule(false);
      setCurrent(trimmedName);
      setEditedName(trimmedName);
      loadRules();
      showToast('保存成功!');
    } else if (current) {
      // 编辑现有规则
      if (trimmedName !== current) {
        // 名称已修改，需要重命名（删除旧的，创建新的）
        if (rules.some(r => r.name === trimmedName)) {
          showToast('该规则名称已存在，请使用其他名称', 'error');
          return;
        }
        await api.createPropagationRule(trimmedName, ruleData.templateName);
        await api.savePropagationRule(trimmedName, ruleData.templateName, ruleData.columnRules);
        await api.deletePropagationRule(current);
        setCurrent(trimmedName);
        setEditedName(trimmedName);
      } else {
        // 名称未修改，直接保存
        await api.savePropagationRule(current, ruleData.templateName, ruleData.columnRules);
      }
      loadRules();
      showToast('保存成功!');
    }
  };

  const handleCancelNew = () => {
    setIsNewRule(false);
    setRuleData(null);
    setCurrent(null);
    setTemplateColumns([]);
  };

  const generatePreview = (pattern: string) => {
    if (!pattern) return '';
    let preview = pattern
      .replace(/\{X\}/g, '1')
      .replace(/\{Y\}/g, '1')
      .replace(/\{Z(\d+)\}/g, (_, n) => `[第${n}列Z值]`);
    templateColumns.forEach(col => {
      preview = preview.replace(new RegExp(`\\{${col}\\}`, 'g'), `[${col}]`);
    });
    return preview;
  };

  // 统计已配置的列数
  const configuredCount = ruleData ? Object.values(ruleData.columnRules).filter(v => v).length : 0;

  return (
    <div className="p-6 h-full flex flex-col">
      {/* Toast 通知 */}
      <div className={`fixed top-6 right-6 z-50 px-5 py-3 rounded-lg shadow-lg transition-all duration-300 ${
        toast.show ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2 pointer-events-none'
      } ${
        toast.type === 'success'
          ? 'bg-green-500 text-white'
          : 'bg-red-500 text-white'
      }`}>
        <div className="flex items-center gap-2">
          {toast.type === 'success' ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          )}
          <span className="font-medium">{toast.message}</span>
        </div>
      </div>

      {/* 确认弹窗 */}
      {confirmDialog.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setConfirmDialog(prev => ({ ...prev, show: false }))}
          />
          <div className="relative bg-white rounded-xl shadow-2xl p-6 w-[400px] animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-800">{confirmDialog.title}</h3>
            </div>
            <p className="text-gray-600 mb-6 pl-[52px]">{confirmDialog.message}</p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmDialog(prev => ({ ...prev, show: false }))}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium transition"
              >
                取消
              </button>
              <button
                onClick={confirmDialog.onConfirm}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-medium transition"
              >
                确定删除
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 页面标题和说明 */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold">传播规则管理</h2>
        <p className="text-gray-500 text-sm mt-1">
          传播规则用于自动填充模板中的其他列，让数据生成更高效
        </p>
      </div>

      {/* 功能说明卡片 - 仅在没有选中规则且列表为空时显示 */}
      {!ruleData && !isNewRule && rules.length === 0 && (
        <div className="mb-6 p-6 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
          <h3 className="font-semibold text-blue-800 mb-3">什么是传播规则？</h3>
          <div className="grid grid-cols-3 gap-6 text-sm">
            <div className="flex gap-3">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-blue-600 font-bold">1</span>
              </div>
              <div>
                <p className="font-medium text-gray-700">选择模板</p>
                <p className="text-gray-500 text-xs mt-1">关联一个模板文件，获取所有可配置的列</p>
              </div>
            </div>
            <div className="flex gap-3">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-blue-600 font-bold">2</span>
              </div>
              <div>
                <p className="font-medium text-gray-700">配置列规则</p>
                <p className="text-gray-500 text-xs mt-1">使用占位符定义每列的自动填充规则</p>
              </div>
            </div>
            <div className="flex gap-3">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-blue-600 font-bold">3</span>
              </div>
              <div>
                <p className="font-medium text-gray-700">数据生成时应用</p>
                <p className="text-gray-500 text-xs mt-1">在数据生成页面选择此规则，自动填充各列</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-6 items-stretch flex-1 min-h-0">
        {/* 左侧规则列表 */}
        <div className="w-72 flex-shrink-0">
          <div className="bg-white rounded-xl shadow-sm border p-4 flex flex-col h-[calc(100vh-120px)]">
            <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center justify-between">
              <span>已保存的规则</span>
              <span className="text-xs text-gray-400 font-normal">{rules.length} 个</span>
            </h3>

            {rules.length === 0 ? (
              <div className="text-center py-6 text-gray-400 flex-1 min-h-0 flex flex-col justify-center">
                <p className="text-sm">暂无规则</p>
                <p className="text-xs mt-1">点击下方按钮创建</p>
              </div>
            ) : (
              <div className="space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
                {rules.map(rule => (
                  <div
                    key={rule.name}
                    className={`p-3 rounded-lg border cursor-pointer transition-all ${
                      current === rule.name && !isNewRule
                        ? 'bg-blue-50 border-blue-300'
                        : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                    }`}
                    onClick={() => openRule(rule.name)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <p className={`font-medium truncate text-sm ${current === rule.name && !isNewRule ? 'text-blue-700' : 'text-gray-700'}`}>
                          {rule.name}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {rule.templateName || '未关联模板'}
                        </p>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(rule.name);
                        }}
                        className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors"
                        title="删除"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 新建规则按钮 */}
            <div className="flex-shrink-0 pt-3 border-t mt-3">
              <button
                onClick={handleCreateNew}
                className="w-full px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition"
              >
                + 新建规则
              </button>
            </div>
          </div>
        </div>

        {/* 右侧配置区 */}
        <div className="flex-1 min-w-0 h-[calc(100vh-120px)]">
          {ruleData ? (
            <div className="flex flex-col gap-4 h-full">
              {/* 步骤1: 基本信息 */}
              <div className="bg-white rounded-xl shadow-sm border p-5 flex-shrink-0">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-7 h-7 bg-blue-100 rounded-full flex items-center justify-center">
                    <span className="text-blue-600 font-bold text-sm">1</span>
                  </div>
                  <h3 className="font-semibold text-gray-800">基本设置</h3>
                  {isNewRule && (
                    <span className="px-2 py-0.5 bg-orange-100 text-orange-600 text-xs rounded-lg">新建中</span>
                  )}
                  <div className="ml-auto flex gap-2">
                    {isNewRule && (
                      <button
                        onClick={handleCancelNew}
                        className="px-4 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 text-sm transition"
                      >
                        取消
                      </button>
                    )}
                    <button
                      onClick={handleSave}
                      className="px-4 py-2 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-lg hover:from-green-700 hover:to-green-800 text-sm font-medium shadow-md transition"
                    >
                      保存
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-gray-600">规则名称 <span className="text-red-500">*</span></label>
                    <input
                      value={editedName}
                      onChange={e => setEditedName(e.target.value)}
                      placeholder="输入规则名称"
                      className="w-full p-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-gray-600">关联模板 <span className="text-red-500">*</span></label>
                    <select
                      value={ruleData.templateName}
                      onChange={e => handleTemplateChange(e.target.value)}
                      className="w-full p-2.5 border border-gray-200 rounded-lg bg-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="">请选择模板</option>
                      {templates.map(t => (
                        <option key={t.name} value={t.name}>{t.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 flex-shrink-0">
                <p className="text-xs font-medium text-gray-600 mb-2">可用占位符：</p>
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
                  <div className="flex items-center gap-1">
                    <code className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded">{'{X}'}</code>
                    <span className="text-gray-500">: 占位符</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <code className="px-2 py-0.5 bg-green-100 text-green-700 rounded">{'{Y}'}</code>
                    <span className="text-gray-500">: 占位符</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <code className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded">{'{Z1}'}</code>
                    <span className="text-gray-500">: 占位符，映射表第一列</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <code className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded">{'{列名}'}</code>
                    <span className="text-gray-500">: 引用其他列的值</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl shadow-sm border overflow-hidden flex-1 flex flex-col min-h-0">
                <div className="p-5 border-b border-gray-100 flex-shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 bg-blue-100 rounded-full flex items-center justify-center">
                      <span className="text-blue-600 font-bold text-sm">2</span>
                    </div>
                    <h3 className="font-semibold text-gray-800">配置列规则</h3>
                    {templateColumns.length > 0 && (
                      <span className="text-xs text-gray-500">
                        已配置 {configuredCount}/{templateColumns.length} 列
                      </span>
                    )}
                  </div>
                </div>

                {templateColumns.length > 0 ? (
                  <div className="overflow-auto flex-1">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 sticky top-0">
                        <tr>
                          <th className="px-4 py-2.5 text-left font-medium text-gray-600 w-40">列名</th>
                          <th className="px-4 py-2.5 text-left font-medium text-gray-600">填充规则</th>
                          <th className="px-4 py-2.5 text-left font-medium text-gray-600 w-48">预览效果</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {templateColumns.map((col, idx) => (
                          <tr key={col} className="hover:bg-gray-50/50">
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-2">
                                <span className="w-5 h-5 bg-gray-100 rounded text-xs flex items-center justify-center text-gray-500">
                                  {idx + 1}
                                </span>
                                <span className="font-medium text-gray-700 truncate">{col}</span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                value={ruleData.columnRules[col] || ''}
                                onChange={e => updateColumnRule(col, e.target.value)}
                                placeholder="例如: 设备_{X}_{Y} 或 {其他列名}_后缀"
                                className="w-full p-2 border border-gray-200 rounded text-sm font-mono focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              {ruleData.columnRules[col] ? (
                                <code className="text-xs text-green-600 bg-green-50 px-2 py-1 rounded block truncate">
                                  {generatePreview(ruleData.columnRules[col])}
                                </code>
                              ) : (
                                <span className="text-xs text-gray-400">留空 = 不自动填充</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-5">
                    <div className="text-center py-8 text-gray-400 border-2 border-dashed rounded-lg">
                      <svg className="w-10 h-10 mx-auto mb-2 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <p className="text-sm">请先在上方选择关联模板</p>
                      <p className="text-xs mt-1">选择后将显示模板中的所有列</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl shadow-sm border p-8 text-center h-full flex flex-col justify-center">
              <div className="w-14 h-14 mx-auto mb-3 bg-blue-50 rounded-full flex items-center justify-center">
                <svg className="w-7 h-7 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-700 mb-2">开始配置传播规则</h3>
              <p className="text-gray-500 text-sm mb-4">
                从左侧选择已有规则进行编辑<br/>
                或点击"新建规则"创建新的传播规则
              </p>
              <button
                onClick={handleCreateNew}
                className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition mx-auto"
              >
                + 新建规则
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

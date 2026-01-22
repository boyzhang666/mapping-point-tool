import { useState, useEffect, useRef } from 'react';
import { api } from '../api';
import type { MappingFile, MappingData } from '../types';

interface ToastState {
  show: boolean;
  message: string;
  type: 'success' | 'error';
}

export function MappingsPage() {
  const [files, setFiles] = useState<MappingFile[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [data, setData] = useState<MappingData | null>(null);
  const [isNewMapping, setIsNewMapping] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCols, setNewCols] = useState('');
  const [toast, setToast] = useState<ToastState>({ show: false, message: '', type: 'success' });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [newColumnName, setNewColumnName] = useState('');
  const [showAddColumn, setShowAddColumn] = useState(false);
  const [editedName, setEditedName] = useState('');  // 编辑中的表名
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stripFileExtension = (filename: string) => filename.replace(/\.(csv|xlsx)$/i, '');

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast(prev => ({ ...prev, show: false })), 2500);
  };

  const loadFiles = () => api.getMappings().then(setFiles);

  useEffect(() => { loadFiles(); }, []);

  const openMapping = async (name: string) => {
    setIsNewMapping(false);
    setCurrent(name);
    // 设置编辑中的表名（去掉扩展名）
    setEditedName(stripFileExtension(name));
    try {
      const d = await api.getMapping(name);
      setData(d);
    } catch (err) {
      console.error('打开映射表失败:', err);
      showToast('打开文件失败，文件可能已损坏', 'error');
      setCurrent(null);
      setData(null);
      setEditedName('');
    }
  };

  const handleDelete = async (name: string) => {
    await api.deleteMapping(name);
    loadFiles();
    if (current === name) {
      setCurrent(null);
      setData(null);
    }
    setShowDeleteConfirm(null);
    showToast('删除成功!');
  };

  const handleCreateNew = () => {
    setIsNewMapping(true);
    setCurrent(null);
    setNewName('');
    setNewCols('');
    setData(null);
  };

  const handleCreate = async () => {
    if (!newName.trim()) {
      showToast('请输入映射表名称', 'error');
      return;
    }
    if (files.some(f => f.name === newName.trim() || f.name === `${newName.trim()}.csv`)) {
      showToast('该名称已存在，请使用其他名称', 'error');
      return;
    }
    const cols = newCols.split(',').map(s => s.trim()).filter(Boolean);
    await api.createMapping(newName.trim(), cols.length ? cols : ['列1', '列2']);
    setIsNewMapping(false);
    loadFiles();
    // 自动打开新建的映射表
    const filename = newName.trim().endsWith('.csv') ? newName.trim() : `${newName.trim()}.csv`;
    openMapping(filename);
    showToast('创建成功!');
  };

  const handleCancelNew = () => {
    setIsNewMapping(false);
    setNewName('');
    setNewCols('');
  };

  const updateCell = (rowIdx: number, col: string, value: string) => {
    if (!data) return;
    const newData = [...data.data];
    newData[rowIdx] = { ...newData[rowIdx], [col]: value };
    setData({ ...data, data: newData });
  };

  const addRow = () => {
    if (!data) return;
    const newRow: Record<string, string> = {};
    data.columns.forEach(c => newRow[c] = '');
    setData({ ...data, data: [...data.data, newRow] });
  };

  const deleteRow = (rowIdx: number) => {
    if (!data) return;
    const newDataArr = data.data.filter((_, i) => i !== rowIdx);
    setData({ ...data, data: newDataArr });
  };

  const addColumn = () => {
    if (!newColumnName.trim() || !data) {
      showToast('请输入列名', 'error');
      return;
    }
    if (data.columns.includes(newColumnName.trim())) {
      showToast('列名已存在', 'error');
      return;
    }
    const newData = data.data.map(row => ({ ...row, [newColumnName.trim()]: '' }));
    setData({ columns: [...data.columns, newColumnName.trim()], data: newData });
    setNewColumnName('');
    setShowAddColumn(false);
  };

  const deleteColumn = (colName: string) => {
    if (!data) return;
    if (data.columns.length <= 1) {
      showToast('至少保留一列', 'error');
      return;
    }
    const newColumns = data.columns.filter(c => c !== colName);
    const newData = data.data.map(row => {
      const { [colName]: removedValue, ...rest } = row;
      void removedValue;
      return rest;
    });
    setData({ columns: newColumns, data: newData });
  };

  const handleSave = async () => {
    if (!current || !data) return;

    const desiredBaseName = stripFileExtension(editedName.trim());
    if (!desiredBaseName) {
      showToast('映射表名称不能为空', 'error');
      return;
    }

    try {
      // 获取当前文件的扩展名
      const ext = current.toLowerCase().endsWith('.xlsx') ? '.xlsx' : '.csv';
      const currentBaseName = stripFileExtension(current);

      // 检查是否需要重命名
      if (desiredBaseName !== currentBaseName) {
        // 检查新名称是否已存在
        const newFilename = desiredBaseName + ext;
        if (files.some(f => f.name.toLowerCase() === newFilename.toLowerCase() && f.name !== current)) {
          showToast('该名称已存在，请使用其他名称', 'error');
          return;
        }

        // 先保存数据
        await api.saveMapping(current, data.data);

        // 然后重命名
        const renameResult = await api.renameMapping(current, desiredBaseName);
        if (!renameResult.success) {
          showToast(renameResult.detail || '重命名失败', 'error');
          return;
        }

        // 更新当前文件名
        setCurrent(renameResult.filename);
        setEditedName(desiredBaseName);
        await loadFiles();
        showToast('保存成功!');
      } else {
        // 名称未变，直接保存数据
        await api.saveMapping(current, data.data);
        showToast('保存成功!');
      }
    } catch (err) {
      console.error('保存失败:', err);
      showToast('保存失败，请重试', 'error');
    }
  };

  // 导入映射表
  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.csv') && !file.name.endsWith('.xlsx')) {
      showToast('只支持 CSV 或 Excel 文件', 'error');
      return;
    }

    // 检查文件名是否已存在
    if (files.some(f => f.name.toLowerCase() === file.name.toLowerCase())) {
      showToast(`文件 "${file.name}" 已存在，请先删除或重命名现有文件`, 'error');
      // 清空 input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    try {
      const result = await api.uploadMapping(file);
      if (result.success) {
        await loadFiles();
        showToast('导入成功!');
        // 自动打开导入的文件
        setTimeout(() => openMapping(result.filename || file.name), 100);
      } else {
        showToast(result.detail || '导入失败', 'error');
      }
    } catch (err) {
      console.error('导入失败:', err);
      showToast('导入失败，请检查文件格式是否正确', 'error');
    }

    // 清空 input 以支持重复上传同名文件
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // 导出映射表（导出当前编辑中的数据为 CSV）
  const handleExport = () => {
    if (!current || !data) return;
    try {
      // 生成 CSV 内容
      const csvRows: string[] = [];
      // 添加表头
      csvRows.push(data.columns.map(col => `"${col.replace(/"/g, '""')}"`).join(','));
      // 添加数据行
      data.data.forEach(row => {
        const rowValues = data.columns.map(col => {
          const val = row[col] || '';
          // 转义双引号并用双引号包裹
          return `"${String(val).replace(/"/g, '""')}"`;
        });
        csvRows.push(rowValues.join(','));
      });

      // 添加 BOM 以支持中文
      const BOM = '\uFEFF';
      const csvContent = BOM + csvRows.join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const exportName = current.replace('.xlsx', '.csv').replace('.csv', '') + '.csv';
      a.download = exportName;
      a.click();
      URL.revokeObjectURL(url);
      showToast('导出成功!');
    } catch (err) {
      console.error('导出失败:', err);
      showToast('导出失败', 'error');
    }
  };

  return (
    <div className="p-6 h-full flex flex-col">
      {/* 隐藏的文件输入 */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx"
        onChange={handleImport}
        className="hidden"
      />

      {/* Toast 通知 */}
      <div className={`fixed top-6 right-6 z-50 px-5 py-3 rounded-lg shadow-lg transition-all duration-300 ${
        toast.show ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2 pointer-events-none'
      } ${
        toast.type === 'success' ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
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

      {/* 页面标题和说明 */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold">映射表管理</h2>
        <p className="text-gray-500 text-sm mt-1">
          映射表用于定义 Z 维度的数据，在数据生成时与 X × Y 进行交叉组合
        </p>
      </div>

      {/* 功能说明卡片 - 仅在没有选中映射表且列表为空时显示 */}
      {!data && !isNewMapping && files.length === 0 && (
        <div className="mb-6 p-6 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-xl border border-purple-200">
          <h3 className="font-semibold text-purple-800 mb-3">什么是映射表？</h3>
          <div className="grid grid-cols-3 gap-6 text-sm">
            <div className="flex gap-3">
              <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-purple-600 font-bold">1</span>
              </div>
              <div>
                <p className="font-medium text-gray-700">定义数据维度</p>
                <p className="text-gray-500 text-xs mt-1">映射表的每一行代表一个 Z 值组合</p>
              </div>
            </div>
            <div className="flex gap-3">
              <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-purple-600 font-bold">2</span>
              </div>
              <div>
                <p className="font-medium text-gray-700">多列支持</p>
                <p className="text-gray-500 text-xs mt-1">可定义多列，用 {'{Z1}'} {'{Z2}'} 引用</p>
              </div>
            </div>
            <div className="flex gap-3">
              <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-purple-600 font-bold">3</span>
              </div>
              <div>
                <p className="font-medium text-gray-700">交叉生成</p>
                <p className="text-gray-500 text-xs mt-1">X × Y × Z 三维交叉生成数据</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-6 flex-1 min-h-0 items-start">
        {/* 左侧映射表列表 */}
        <div className="w-72 flex-shrink-0">
          <div className="bg-white rounded-xl shadow-sm border p-4 flex flex-col h-[calc(100vh-120px)]">
            <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center justify-between">
              <span>已保存的映射表</span>
              <span className="text-xs text-gray-400 font-normal">{files.length} 个</span>
            </h3>

            {files.length === 0 ? (
              <div className="text-center py-6 text-gray-400 flex-1 flex flex-col justify-center">
                <p className="text-sm">暂无映射表</p>
                <p className="text-xs mt-1">点击下方按钮创建</p>
              </div>
            ) : (
              <div className="space-y-2 flex-1 overflow-y-auto min-h-0 pr-1">
                {files.map(f => (
                  <div
                    key={f.name}
                    className={`p-3 rounded-lg border cursor-pointer transition-all ${
                      current === f.name && !isNewMapping
                        ? 'bg-purple-50 border-purple-300'
                        : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                    }`}
                    onClick={() => openMapping(f.name)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <p className={`font-medium truncate text-sm ${current === f.name && !isNewMapping ? 'text-purple-700' : 'text-gray-700'}`}>
                          {f.name.replace('.csv', '').replace('.xlsx', '')}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {f.name.endsWith('.csv') ? 'CSV 文件' : 'Excel 文件'}
                        </p>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowDeleteConfirm(f.name);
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

            {/* 新建映射表按钮 */}
            <div className="flex-shrink-0 pt-3 border-t mt-3">
              <button
                onClick={handleCreateNew}
                className="w-full px-4 py-2.5 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm font-medium transition"
              >
                + 新建映射表
              </button>

              {/* 导入按钮 */}
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full mt-2 px-4 py-2.5 border border-purple-300 text-purple-600 rounded-lg hover:bg-purple-50 text-sm font-medium transition flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                导入映射表
              </button>
            </div>
          </div>
        </div>

        {/* 右侧编辑区 */}
        <div className="flex-1 min-w-0 h-[calc(100vh-120px)]">
          {isNewMapping ? (
            /* 新建映射表表单 */
            <div className="bg-white rounded-xl shadow-sm border p-6">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center">
                  <svg className="w-4 h-4 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                </div>
                <h3 className="font-semibold text-gray-800">新建映射表</h3>
                <span className="px-2 py-0.5 bg-orange-100 text-orange-600 text-xs rounded-lg">新建中</span>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-600">
                    映射表名称 <span className="text-red-500">*</span>
                  </label>
                  <input
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    placeholder="输入映射表名称（将保存为 CSV 文件）"
                    className="w-full p-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-600">
                    列名设置
                  </label>
                  <input
                    value={newCols}
                    onChange={e => setNewCols(e.target.value)}
                    placeholder="输入列名，用逗号分隔（如：设备编码,设备名称）"
                    className="w-full p-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                  <p className="mt-1 text-xs text-gray-400">留空将默认创建"列1, 列2"两列</p>
                </div>

                <div className="p-4 bg-purple-50 rounded-lg border border-purple-100">
                  <p className="text-sm text-purple-700 font-medium mb-2">使用说明</p>
                  <ul className="text-xs text-purple-600 space-y-1">
                    <li>• 映射表的每一行在数据生成时会与 X × Y 进行交叉组合</li>
                    <li>• 第一列可用 <code className="bg-purple-200 px-1 rounded">{'{Z1}'}</code> 引用，第二列用 <code className="bg-purple-200 px-1 rounded">{'{Z2}'}</code>，以此类推</li>
                    <li>• 也可以直接用列名引用，如 <code className="bg-purple-200 px-1 rounded">{'{设备编码}'}</code></li>
                  </ul>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={handleCancelNew}
                    className="px-5 py-2.5 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 text-sm transition"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleCreate}
                    className="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-purple-700 text-white rounded-lg hover:from-purple-700 hover:to-purple-800 text-sm font-medium shadow-md transition"
                  >
                    创建映射表
                  </button>
                </div>
              </div>
            </div>
          ) : data ? (
            /* 编辑映射表 */
            <div className="flex flex-col gap-4 h-full">
              {/* 表头信息 */}
              <div className="bg-white rounded-xl shadow-sm border p-5 flex-shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                      <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
                      </svg>
                    </div>
                    <div>
                      <input
                        value={editedName}
                        onChange={e => setEditedName(e.target.value)}
                        className="font-semibold text-gray-800 bg-transparent border-b border-transparent hover:border-gray-300 focus:border-purple-500 focus:outline-none px-1 -ml-1 min-w-[120px]"
                        placeholder="输入映射表名称"
                      />
                      <p className="text-xs text-gray-500">{data.columns.length} 列 · {data.data.length} 行数据</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowAddColumn(true)}
                      className="px-3 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 text-sm transition flex items-center gap-1"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                      添加列
                    </button>
                    <button
                      onClick={addRow}
                      className="px-3 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 text-sm transition flex items-center gap-1"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                      添加行
                    </button>
                    <button
                      onClick={handleExport}
                      className="px-3 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 text-sm transition flex items-center gap-1"
                      title="导出为 Excel 文件"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      导出
                    </button>
                    <button
                      onClick={handleSave}
                      className="px-4 py-2 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-lg hover:from-green-700 hover:to-green-800 text-sm font-medium shadow-md transition"
                    >
                      保存
                    </button>
                  </div>
                </div>
              </div>

              {/* 占位符参考 */}
              <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 flex-shrink-0">
                <p className="text-xs font-medium text-gray-600 mb-2">占位符引用：</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  {data.columns.map((col, idx) => (
                    <div key={col} className="flex items-center gap-1">
                      <code className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded">{`{Z${idx + 1}}`}</code>
                      <span className="text-gray-400">=</span>
                      <span className="text-gray-600">{col}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 数据表格 - 自适应填充剩余空间 */}
              <div className="bg-white rounded-xl shadow-sm border overflow-hidden flex-1 flex flex-col min-h-0">
                <div className="overflow-auto flex-1">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 sticky top-0">
                      <tr>
                        <th className="px-3 py-3 text-left font-medium text-gray-500 w-12">#</th>
                        {data.columns.map((col, idx) => (
                          <th key={col} className="px-3 py-3 text-left font-medium text-gray-600">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-purple-500 font-mono">Z{idx + 1}</span>
                                <span>{col}</span>
                              </div>
                              {data.columns.length > 1 && (
                                <button
                                  onClick={() => deleteColumn(col)}
                                  className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors"
                                  title="删除列"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                </button>
                              )}
                            </div>
                          </th>
                        ))}
                        <th className="px-3 py-3 text-left font-medium text-gray-500 w-12">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {data.data.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/50">
                          <td className="px-3 py-2 text-gray-400 text-xs">{i + 1}</td>
                          {data.columns.map(col => (
                            <td key={col} className="px-1 py-1">
                              <input
                                value={row[col] || ''}
                                onChange={e => updateCell(i, col, e.target.value)}
                                className="w-full px-2 py-1.5 border border-transparent hover:border-gray-200 focus:border-purple-400 focus:ring-1 focus:ring-purple-400 rounded transition"
                              />
                            </td>
                          ))}
                          <td className="px-3 py-2">
                            <button
                              onClick={() => deleteRow(i)}
                              className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors"
                              title="删除行"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </td>
                        </tr>
                      ))}
                      {data.data.length === 0 && (
                        <tr>
                          <td colSpan={data.columns.length + 2} className="px-4 py-8 text-center text-gray-400">
                            暂无数据
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            /* 空状态引导 */
            <div className="bg-white rounded-xl shadow-sm border p-10 text-center h-full flex flex-col justify-center">
              <div className="w-16 h-16 mx-auto mb-4 bg-purple-50 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-700 mb-2">开始管理映射表</h3>
              <p className="text-gray-500 text-sm mb-4">
                从左侧选择已有映射表进行编辑<br/>
                或点击下方按钮创建或导入
              </p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={handleCreateNew}
                  className="px-5 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm font-medium transition"
                >
                  + 新建映射表
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-5 py-2 border border-purple-300 text-purple-600 rounded-lg hover:bg-purple-50 text-sm font-medium transition flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                  导入映射表
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 删除确认弹窗 */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-xl w-96 shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-800">确认删除</h3>
            </div>
            <p className="text-gray-600 mb-6">
              确定要删除映射表 <span className="font-medium text-gray-800">"{showDeleteConfirm.replace('.csv', '').replace('.xlsx', '')}"</span> 吗？此操作不可恢复。
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowDeleteConfirm(null)}
                className="px-4 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition"
              >
                取消
              </button>
              <button
                onClick={() => handleDelete(showDeleteConfirm)}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 添加列弹窗 */}
      {showAddColumn && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-xl w-96 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">添加新列</h3>
            <input
              value={newColumnName}
              onChange={e => setNewColumnName(e.target.value)}
              placeholder="输入列名"
              className="w-full p-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent mb-4"
              autoFocus
              onKeyDown={e => e.key === 'Enter' && addColumn()}
            />
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => { setShowAddColumn(false); setNewColumnName(''); }}
                className="px-4 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition"
              >
                取消
              </button>
              <button
                onClick={addColumn}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition"
              >
                添加
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

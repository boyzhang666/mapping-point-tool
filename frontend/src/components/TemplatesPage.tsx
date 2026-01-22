import { useState, useEffect, useRef } from 'react';
import { api } from '../api';
import type { TemplateFile, MappingData } from '../types';

interface ToastState {
  show: boolean;
  message: string;
  type: 'success' | 'error';
}

export function TemplatesPage() {
  const [files, setFiles] = useState<TemplateFile[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [data, setData] = useState<MappingData | null>(null);
  const [toast, setToast] = useState<ToastState>({ show: false, message: '', type: 'success' });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast(prev => ({ ...prev, show: false })), 2500);
  };

  const loadFiles = () => api.getTemplates().then(setFiles);

  useEffect(() => { loadFiles(); }, []);

  const viewTemplate = async (name: string) => {
    setCurrent(name);
    try {
      const d = await api.getTemplate(name);
      setData(d);
    } catch (err) {
      console.error('打开模板失败:', err);
      showToast('打开模板失败', 'error');
      setCurrent(null);
      setData(null);
    }
  };

  const handleDelete = async (name: string) => {
    await api.deleteTemplate(name);
    loadFiles();
    if (current === name) {
      setCurrent(null);
      setData(null);
    }
    setShowDeleteConfirm(null);
    showToast('删除成功!');
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.xlsx')) {
      showToast('只支持 Excel (.xlsx) 文件', 'error');
      e.target.value = '';
      return;
    }

    // 检查文件名是否已存在
    if (files.some(f => f.name.toLowerCase() === file.name.toLowerCase())) {
      showToast(`模板 "${file.name}" 已存在，请先删除或重命名`, 'error');
      e.target.value = '';
      return;
    }

    try {
      await api.uploadTemplate(file);
      await loadFiles();
      showToast('上传成功!');
      // 自动打开上传的模板
      setTimeout(() => viewTemplate(file.name), 100);
    } catch (err) {
      console.error('上传失败:', err);
      showToast('上传失败，请检查文件格式', 'error');
    }
    e.target.value = '';
  };

  return (
    <div className="p-6 h-full">
      {/* 隐藏的文件输入 */}
      <input
        type="file"
        ref={fileRef}
        accept=".xlsx"
        onChange={handleUpload}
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
        <h2 className="text-2xl font-bold">模板管理</h2>
        <p className="text-gray-500 text-sm mt-1">
          模板定义了数据生成的列结构，在生成时会基于模板进行 X × Y × Z 交叉填充
        </p>
      </div>

      {/* 功能说明卡片 - 仅在没有选中模板且列表为空时显示 */}
      {!data && files.length === 0 && (
        <div className="mb-6 p-6 bg-gradient-to-r from-blue-50 to-cyan-50 rounded-xl border border-blue-200">
          <h3 className="font-semibold text-blue-800 mb-3">什么是模板？</h3>
          <div className="grid grid-cols-3 gap-6 text-sm">
            <div className="flex gap-3">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-blue-600 font-bold">1</span>
              </div>
              <div>
                <p className="font-medium text-gray-700">定义列结构</p>
                <p className="text-gray-500 text-xs mt-1">模板的列名将作为生成数据的列结构</p>
              </div>
            </div>
            <div className="flex gap-3">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-blue-600 font-bold">2</span>
              </div>
              <div>
                <p className="font-medium text-gray-700">支持占位符</p>
                <p className="text-gray-500 text-xs mt-1">模板数据中可使用 {'{X}'} {'{Y}'} 占位符</p>
              </div>
            </div>
            <div className="flex gap-3">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-blue-600 font-bold">3</span>
              </div>
              <div>
                <p className="font-medium text-gray-700">交叉生成</p>
                <p className="text-gray-500 text-xs mt-1">每行模板数据都会参与 X × Y × Z 交叉</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-6 flex-1 min-h-0 items-start">
        {/* 左侧模板列表 */}
        <div className="w-72 flex-shrink-0">
          <div className="bg-white rounded-xl shadow-sm border p-4 flex flex-col h-[calc(100vh-120px)]">
            <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center justify-between">
              <span>已上传的模板</span>
              <span className="text-xs text-gray-400 font-normal">{files.length} 个</span>
            </h3>

            {files.length === 0 ? (
              <div className="text-center py-6 text-gray-400 flex-1 flex flex-col justify-center">
                <p className="text-sm">暂无模板</p>
                <p className="text-xs mt-1">点击下方按钮上传</p>
              </div>
            ) : (
              <div className="space-y-2 flex-1 overflow-y-auto min-h-0 pr-1">
                {files.map(f => (
                  <div
                    key={f.name}
                    className={`p-3 rounded-lg border cursor-pointer transition-all ${
                      current === f.name
                        ? 'bg-blue-50 border-blue-300'
                        : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                    }`}
                    onClick={() => viewTemplate(f.name)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <p className={`font-medium truncate text-sm ${current === f.name ? 'text-blue-700' : 'text-gray-700'}`}>
                          {f.name.replace('.xlsx', '')}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Excel 模板文件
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

            {/* 上传模板按钮 */}
            <div className="flex-shrink-0 pt-3 border-t mt-3">
              <button
                onClick={() => fileRef.current?.click()}
                className="w-full px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                上传模板
              </button>
            </div>
          </div>
        </div>

        {/* 右侧预览区 */}
        <div className="flex-1 min-w-0 h-[calc(100vh-120px)]">
          {data ? (
            <div className="flex flex-col gap-4 h-full pr-1">
              {/* 模板信息头 */}
              <div className="bg-white rounded-xl shadow-sm border p-5 flex-shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                      <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-800">{current?.replace('.xlsx', '')}</h3>
                      <p className="text-xs text-gray-500">{data.columns.length} 列 · {data.data.length} 行数据</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 bg-blue-100 text-blue-700 text-xs rounded-lg font-medium">
                      Excel 模板
                    </span>
                  </div>
                </div>
              </div>

              {/* 列结构说明 */}
              <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 flex-shrink-0">
                <p className="text-xs font-medium text-gray-600 mb-2">模板列结构：</p>
                <div className="flex flex-wrap gap-2">
                  {data.columns.map((col, idx) => (
                    <span
                      key={col}
                      className="px-2 py-1 bg-white border border-gray-200 rounded text-xs text-gray-700"
                    >
                      <span className="text-gray-400 mr-1">{idx + 1}.</span>
                      {col}
                    </span>
                  ))}
                </div>
              </div>

              {/* 数据预览表格 - 自适应填充剩余空间 */}
              <div className="bg-white rounded-xl shadow-sm border overflow-hidden flex-1 flex flex-col min-h-0">
                <div className="px-5 py-3 bg-slate-50 border-b flex-shrink-0">
                  <h4 className="text-sm font-medium text-gray-700">数据预览</h4>
                </div>
                <div className="overflow-auto flex-1">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 sticky top-0">
                      <tr>
                        <th className="px-3 py-3 text-left font-medium text-gray-500 w-12">#</th>
                        {data.columns.map(col => (
                          <th key={col} className="px-3 py-3 text-left font-medium text-gray-600">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {data.data.length > 0 ? (
                        data.data.slice(0, 50).map((row, i) => (
                          <tr key={i} className="hover:bg-slate-50/50">
                            <td className="px-3 py-2 text-gray-400 text-xs">{i + 1}</td>
                            {data.columns.map(col => (
                              <td key={col} className="px-3 py-2 text-gray-600">
                                {row[col] || <span className="text-gray-300">-</span>}
                              </td>
                            ))}
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={data.columns.length + 1} className="px-4 py-8 text-center text-gray-400">
                            <p>模板暂无数据行</p>
                            <p className="text-xs mt-1">仅有列结构定义</p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {data.data.length > 50 && (
                  <div className="px-5 py-3 bg-gray-50 border-t text-sm text-gray-500 flex-shrink-0">
                    显示前 50 行，共 {data.data.length} 行
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* 空状态引导 */
            <div className="bg-white rounded-xl shadow-sm border p-10 text-center h-full flex flex-col justify-center">
              <div className="w-16 h-16 mx-auto mb-4 bg-blue-50 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-700 mb-2">开始管理模板</h3>
              <p className="text-gray-500 text-sm mb-4">
                从左侧选择已有模板进行预览<br/>
                或点击下方按钮上传新模板
              </p>
              <button
                onClick={() => fileRef.current?.click()}
                className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition flex items-center gap-2 mx-auto"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                上传模板
              </button>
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
              确定要删除模板 <span className="font-medium text-gray-800">"{showDeleteConfirm.replace('.xlsx', '')}"</span> 吗？此操作不可恢复。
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
    </div>
  );
}

// 开发环境使用完整地址，生产环境使用相对路径
const API_BASE = import.meta.env.DEV ? 'http://localhost:8000' : '';

export const api = {
  // 映射表
  getMappings: () => fetch(`${API_BASE}/api/mappings`).then(r => r.json()),

  getMapping: (name: string) =>
    fetch(`${API_BASE}/api/mappings/${encodeURIComponent(name)}`).then(r => r.json()),

  deleteMapping: (name: string) =>
    fetch(`${API_BASE}/api/mappings/${encodeURIComponent(name)}`, { method: 'DELETE' }).then(r => r.json()),

  createMapping: (name: string, columns: string[]) =>
    fetch(`${API_BASE}/api/mappings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, columns })
    }).then(r => r.json()),

  saveMapping: (name: string, data: Record<string, string>[]) =>
    fetch(`${API_BASE}/api/mappings/${encodeURIComponent(name)}/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data })
    }).then(r => r.json()),

  renameMapping: async (oldName: string, newName: string) => {
    const res = await fetch(`${API_BASE}/api/mappings/${encodeURIComponent(oldName)}/rename`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ new_name: newName })
    });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, detail: data.detail || '重命名失败' };
    }
    return data;
  },

  uploadMapping: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_BASE}/api/mappings/upload`, { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, detail: data.detail || '上传失败' };
    }
    return data;
  },

  exportMapping: async (name: string) => {
    const res = await fetch(`${API_BASE}/api/mappings/${encodeURIComponent(name)}/export`);
    return res.blob();
  },

  // 模板
  getTemplates: () => fetch(`${API_BASE}/api/templates`).then(r => r.json()),

  getTemplate: (name: string) =>
    fetch(`${API_BASE}/api/templates/${encodeURIComponent(name)}`).then(r => r.json()),

  deleteTemplate: (name: string) =>
    fetch(`${API_BASE}/api/templates/${encodeURIComponent(name)}`, { method: 'DELETE' }).then(r => r.json()),

  uploadTemplate: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return fetch(`${API_BASE}/api/templates/upload`, { method: 'POST', body: formData }).then(r => r.json());
  },

  // 数据生成
  generate: (template: string, mapping: string, pattern: string, xValues: string[], yValues: string[]) =>
    fetch(`${API_BASE}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        template, mapping, column_pattern: pattern,
        x_values: xValues, y_values: yValues
      })
    }).then(r => r.json()),

  exportData: async (data: Record<string, string>[], columns: string[]) => {
    const res = await fetch(`${API_BASE}/api/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data, columns })
    });
    return res.blob();
  },

  // 传播规则
  getPropagationRules: () => fetch(`${API_BASE}/api/propagations`).then(r => r.json()),

  getPropagationRule: (name: string) =>
    fetch(`${API_BASE}/api/propagations/${encodeURIComponent(name)}`).then(r => r.json()),

  deletePropagationRule: (name: string) =>
    fetch(`${API_BASE}/api/propagations/${encodeURIComponent(name)}`, { method: 'DELETE' }).then(r => r.json()),

  createPropagationRule: (name: string, templateName: string) =>
    fetch(`${API_BASE}/api/propagations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, template_name: templateName })
    }).then(r => r.json()),

  savePropagationRule: (name: string, templateName: string, columnRules: Record<string, string>) =>
    fetch(`${API_BASE}/api/propagations/${encodeURIComponent(name)}/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ template_name: templateName, column_rules: columnRules })
    }).then(r => r.json()),

  getPropagationRulesByTemplate: (templateName: string) =>
    fetch(`${API_BASE}/api/propagations/by-template/${encodeURIComponent(templateName)}`).then(r => r.json())
};

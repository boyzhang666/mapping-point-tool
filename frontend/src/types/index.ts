export interface MappingFile {
  name: string;
}

export interface MappingData {
  columns: string[];
  data: Record<string, string>[];
}

export interface TemplateFile {
  name: string;
}

export interface GenerateResult {
  columns: string[];
  data: Record<string, string>[];
}

// 传播规则：定义除编码列外其他列的填充规则
export interface PropagationRule {
  name: string;
  templateName: string; // 适用的模板名称
  columnRules: Record<string, string>; // 列名 -> 规则模式（支持 {X}, {Y} 占位符）
}

export interface PropagationRuleFile {
  name: string;
  templateName: string;
}

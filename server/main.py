import os
import sys
import json
import webbrowser
import threading
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import pandas as pd
import io

# 判断是否为打包后的环境
def is_frozen():
    return getattr(sys, 'frozen', False)

# 获取应用程序基础目录
def get_app_dir():
    if is_frozen():
        # 打包后的路径
        return os.path.dirname(sys.executable)
    else:
        # 开发环境
        return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

app = FastAPI(title="映射点数据生成工具")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = get_app_dir()
DATA_DIR = os.path.join(BASE_DIR, 'data')
TEMPLATE_DIR = os.path.join(BASE_DIR, 'template')
PROPAGATION_DIR = os.path.join(BASE_DIR, 'propagation')
STATIC_DIR = os.path.join(BASE_DIR, 'static')

os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(TEMPLATE_DIR, exist_ok=True)
os.makedirs(PROPAGATION_DIR, exist_ok=True)


@app.get("/api/health")
def health_check():
    """健康检查接口"""
    return {"status": "ok"}


def normalize_filename(filename: str) -> str:
    safe = os.path.basename(filename).replace("\\", "_").replace("/", "_")
    root, ext = os.path.splitext(safe)
    return f"{root}{ext.lower()}"


# ==================== 数据模型 ====================

class MappingCreate(BaseModel):
    name: str
    columns: list[str]

class MappingRowAdd(BaseModel):
    row: dict

class MappingSave(BaseModel):
    data: list[dict]

class GenerateRequest(BaseModel):
    template: str
    mapping: str
    column_pattern: str = ""
    x_values: list[str] = []
    y_values: list[str] = []

class ExportRequest(BaseModel):
    data: list[dict]
    columns: list[str]

class PropagationCreate(BaseModel):
    name: str
    template_name: str

class PropagationSave(BaseModel):
    template_name: str
    column_rules: dict[str, str]

class MappingRename(BaseModel):
    new_name: str


# ==================== 映射表管理 ====================

@app.get("/api/mappings")
def get_mappings():
    files = []
    for f in os.listdir(DATA_DIR):
        if f.lower().endswith(('.csv', '.xlsx')) and not f.startswith('.'):
            files.append({"name": f})
    return files

@app.get("/api/mappings/{filename}")
def get_mapping_data(filename: str):
    filepath = os.path.join(DATA_DIR, filename)
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="文件不存在")

    if filename.lower().endswith('.csv'):
        # 使用 UTF-8-SIG 编码读取 CSV（兼容带 BOM 的文件）
        df = pd.read_csv(filepath, encoding='utf_8_sig')
    else:
        df = pd.read_excel(filepath)

    return {"columns": df.columns.tolist(), "data": df.fillna("").to_dict('records')}

@app.delete("/api/mappings/{filename}")
def delete_mapping(filename: str):
    filepath = os.path.join(DATA_DIR, filename)
    if os.path.exists(filepath):
        os.remove(filepath)
        return {"success": True}
    raise HTTPException(status_code=404, detail="文件不存在")

@app.post("/api/mappings")
def create_mapping(data: MappingCreate):
    name = data.name.strip()
    filename = name if name.lower().endswith('.csv') else f"{name}.csv"
    filename = normalize_filename(filename)
    filepath = os.path.join(DATA_DIR, filename)
    df = pd.DataFrame(columns=data.columns)
    df.to_csv(filepath, index=False, encoding='utf_8_sig')
    return {"success": True, "filename": filename}

@app.post("/api/mappings/{filename}/save")
def save_mapping_data(filename: str, data: MappingSave):
    filepath = os.path.join(DATA_DIR, filename)
    df = pd.DataFrame(data.data)

    if filename.lower().endswith('.csv'):
        # 使用 UTF-8-SIG 编码写入 CSV（兼容带 BOM 的文件）
        df.to_csv(filepath, index=False, encoding='utf_8_sig')
    else:
        df.to_excel(filepath, index=False)

    return {"success": True}

@app.post("/api/mappings/{filename}/rename")
def rename_mapping(filename: str, data: MappingRename):
    old_path = os.path.join(DATA_DIR, filename)
    if not os.path.exists(old_path):
        raise HTTPException(status_code=404, detail="文件不存在")

    # 处理新文件名
    new_name = data.new_name.strip()
    if not new_name:
        raise HTTPException(status_code=400, detail="文件名不能为空")

    # 保持原有扩展名
    old_ext = os.path.splitext(filename)[1].lower()
    if not new_name.lower().endswith(old_ext):
        new_name = new_name + old_ext

    new_name = normalize_filename(new_name)
    new_path = os.path.join(DATA_DIR, new_name)

    # 检查新文件名是否已存在（排除自己）
    if new_name != filename and os.path.exists(new_path):
        raise HTTPException(status_code=400, detail="该文件名已存在")

    # 重命名文件
    if new_name != filename:
        os.rename(old_path, new_path)

    return {"success": True, "filename": new_name}

@app.post("/api/mappings/upload")
async def upload_mapping(file: UploadFile = File(...)):
    upload_name = normalize_filename(file.filename)
    if not upload_name.lower().endswith(('.csv', '.xlsx')):
        raise HTTPException(status_code=400, detail="只支持 csv 或 xlsx 文件")

    filepath = os.path.join(DATA_DIR, upload_name)
    content = await file.read()

    # 验证文件是否可以正确读取
    try:
        if upload_name.lower().endswith('.csv'):
            # 依次尝试 UTF-8-SIG / UTF-8 / GB18030，保证 Excel 默认保存（GBK）也能被转换
            df = None
            parse_errors = []
            for enc in ('utf_8_sig', 'utf-8', 'gb18030'):
                try:
                    df = pd.read_csv(io.BytesIO(content), encoding=enc)
                    break
                except Exception as e:
                    parse_errors.append(f"{enc}: {e}")
            if df is None:
                raise ValueError("; ".join(parse_errors))
            if len(df.columns) == 0:
                raise ValueError("文件内容为空或格式不正确")
            # 统一重新保存为 UTF-8-SIG，后续读取编码一致
            df.to_csv(filepath, index=False, encoding='utf_8_sig')
        else:
            df = pd.read_excel(io.BytesIO(content))
            if len(df.columns) == 0:
                raise ValueError("文件内容为空或格式不正确")
            with open(filepath, 'wb') as f:
                f.write(content)
    except HTTPException:
        raise
    except Exception as e:
        # 文件无法读取，删除并返回错误
        if os.path.exists(filepath):
            os.remove(filepath)
        raise HTTPException(status_code=400, detail=f"文件格式错误，无法解析: {str(e)}")

    return {"success": True, "filename": upload_name}

@app.get("/api/mappings/{filename}/export")
def export_mapping(filename: str):
    filepath = os.path.join(DATA_DIR, filename)
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="文件不存在")

    if filename.lower().endswith('.csv'):
        # 使用 UTF-8-SIG 编码读取 CSV（兼容带 BOM 的文件）
        df = pd.read_csv(filepath, encoding='utf_8_sig')
    else:
        df = pd.read_excel(filepath)

    output = io.BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df.to_excel(writer, index=False)
    output.seek(0)

    export_name = filename.replace('.csv', '.xlsx') if filename.endswith('.csv') else filename

    return StreamingResponse(
        output,
        media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers={"Content-Disposition": f"attachment; filename={export_name}"}
    )


# ==================== 模板管理 ====================

@app.get("/api/templates")
def get_templates():
    files = []
    for f in os.listdir(TEMPLATE_DIR):
        if f.endswith('.xlsx') and not f.startswith('.'):
            files.append({"name": f})
    return files

@app.get("/api/templates/{filename}")
def get_template_data(filename: str):
    filepath = os.path.join(TEMPLATE_DIR, filename)
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="文件不存在")

    df = pd.read_excel(filepath)
    return {"columns": df.columns.tolist(), "data": df.fillna("").to_dict('records')}

@app.delete("/api/templates/{filename}")
def delete_template(filename: str):
    filepath = os.path.join(TEMPLATE_DIR, filename)
    if os.path.exists(filepath):
        os.remove(filepath)
        return {"success": True}
    raise HTTPException(status_code=404, detail="文件不存在")

@app.post("/api/templates/upload")
async def upload_template(file: UploadFile = File(...)):
    if not file.filename.endswith('.xlsx'):
        raise HTTPException(status_code=400, detail="只支持xlsx文件")

    filepath = os.path.join(TEMPLATE_DIR, file.filename)
    content = await file.read()
    with open(filepath, 'wb') as f:
        f.write(content)

    return {"success": True, "filename": file.filename}


# ==================== 数据生成 ====================

@app.post("/api/generate")
def generate_data(req: GenerateRequest):
    template_path = os.path.join(TEMPLATE_DIR, req.template)
    if not os.path.exists(template_path):
        raise HTTPException(status_code=404, detail="模板不存在")

    mapping_path = os.path.join(DATA_DIR, req.mapping)
    if not os.path.exists(mapping_path):
        raise HTTPException(status_code=404, detail="映射表不存在")

    template_df = pd.read_excel(template_path)

    if req.mapping.endswith('.csv'):
        # 使用 UTF-8-SIG 编码读取 CSV（兼容带 BOM 的文件）
        mapping_df = pd.read_csv(mapping_path, encoding='utf_8_sig')
    else:
        mapping_df = pd.read_excel(mapping_path)

    x_values = req.x_values if req.x_values else [""]
    y_values = req.y_values if req.y_values else [""]

    result = []
    for _, row in template_df.iterrows():
        for x in x_values:
            for y in y_values:
                new_row = row.to_dict()
                for col in new_row:
                    if isinstance(new_row[col], str):
                        new_row[col] = new_row[col].replace('{X}', str(x)).replace('{Y}', str(y))
                    elif pd.isna(new_row[col]):
                        new_row[col] = ""
                result.append(new_row)

    return {"columns": template_df.columns.tolist(), "data": result}

@app.post("/api/export")
def export_data(req: ExportRequest):
    # 先从字典列表创建 DataFrame（使用字典的键作为列名）
    df = pd.DataFrame(req.data)
    # 如果指定了列顺序，则按指定顺序重排列（只保留存在的列）
    if req.columns:
        existing_cols = [c for c in req.columns if c in df.columns]
        df = df[existing_cols]
    output = io.BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df.to_excel(writer, index=False)
    output.seek(0)

    return StreamingResponse(
        output,
        media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers={"Content-Disposition": "attachment; filename=generated_data.xlsx"}
    )


# ==================== 传播规则管理 ====================

@app.get("/api/propagations")
def get_propagations():
    rules = []
    for f in os.listdir(PROPAGATION_DIR):
        if f.endswith('.json') and not f.startswith('.'):
            filepath = os.path.join(PROPAGATION_DIR, f)
            with open(filepath, 'r', encoding='utf-8') as file:
                data = json.load(file)
                rules.append({
                    "name": f.replace('.json', ''),
                    "templateName": data.get("templateName", "")
                })
    return rules

@app.get("/api/propagations/{name}")
def get_propagation(name: str):
    filepath = os.path.join(PROPAGATION_DIR, f"{name}.json")
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="传播规则不存在")

    with open(filepath, 'r', encoding='utf-8') as f:
        data = json.load(f)
    return data

@app.delete("/api/propagations/{name}")
def delete_propagation(name: str):
    filepath = os.path.join(PROPAGATION_DIR, f"{name}.json")
    if os.path.exists(filepath):
        os.remove(filepath)
        return {"success": True}
    raise HTTPException(status_code=404, detail="传播规则不存在")

@app.post("/api/propagations")
def create_propagation(data: PropagationCreate):
    filepath = os.path.join(PROPAGATION_DIR, f"{data.name}.json")
    rule_data = {
        "name": data.name,
        "templateName": data.template_name,
        "columnRules": {}
    }
    with open(filepath, 'w', encoding='utf-8') as f:
        json.dump(rule_data, f, ensure_ascii=False, indent=2)
    return {"success": True, "name": data.name}

@app.post("/api/propagations/{name}/save")
def save_propagation(name: str, data: PropagationSave):
    filepath = os.path.join(PROPAGATION_DIR, f"{name}.json")
    rule_data = {
        "name": name,
        "templateName": data.template_name,
        "columnRules": data.column_rules
    }
    with open(filepath, 'w', encoding='utf-8') as f:
        json.dump(rule_data, f, ensure_ascii=False, indent=2)
    return {"success": True}

@app.get("/api/propagations/by-template/{template_name}")
def get_propagations_by_template(template_name: str):
    rules = []
    for f in os.listdir(PROPAGATION_DIR):
        if f.endswith('.json') and not f.startswith('.'):
            filepath = os.path.join(PROPAGATION_DIR, f)
            with open(filepath, 'r', encoding='utf-8') as file:
                data = json.load(file)
                if data.get("templateName") == template_name:
                    rules.append({
                        "name": f.replace('.json', ''),
                        "templateName": data.get("templateName", ""),
                        "columnRules": data.get("columnRules", {})
                    })
    return rules


# ==================== 静态文件服务（打包后使用）====================
# 注意：必须在所有 API 路由之后定义，否则 catch-all 路由会覆盖 API 路由

def setup_static_files():
    """设置静态文件服务，在所有 API 路由注册后调用"""
    if os.path.exists(STATIC_DIR):
        # 挂载 assets 目录
        assets_dir = os.path.join(STATIC_DIR, "assets")
        if os.path.exists(assets_dir):
            app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

        @app.get("/")
        async def serve_index():
            return FileResponse(os.path.join(STATIC_DIR, "index.html"))

        @app.get("/{path:path}")
        async def serve_static(path: str):
            # API 路径不处理（已被上面的路由处理）
            if path.startswith("api/"):
                raise HTTPException(status_code=404)
            file_path = os.path.join(STATIC_DIR, path)
            if os.path.exists(file_path) and os.path.isfile(file_path):
                return FileResponse(file_path)
            # 对于 SPA 路由，返回 index.html
            return FileResponse(os.path.join(STATIC_DIR, "index.html"))

# 设置静态文件服务
setup_static_files()


if __name__ == "__main__":
    import uvicorn

    port = 8000

    # 打包环境下自动打开浏览器
    if is_frozen():
        def open_browser():
            webbrowser.open(f"http://localhost:{port}")
        # 延迟 1.5 秒后打开浏览器，确保服务器已启动
        threading.Timer(1.5, open_browser).start()
        print(f"映射点数据生成工具已启动，正在打开浏览器...")
        print(f"如果浏览器没有自动打开，请手动访问: http://localhost:{port}")
        print("按 Ctrl+C 关闭程序")

    uvicorn.run(app, host="0.0.0.0", port=port)

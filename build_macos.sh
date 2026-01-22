#!/bin/bash
# 映射点数据生成工具 - macOS/Linux 打包脚本 (cx_Freeze)

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "=================================================="
echo "映射点数据生成工具 - 打包脚本 (cx_Freeze)"
echo "=================================================="

# 检查 Python
if ! command -v python &> /dev/null; then
    echo "错误: 未找到 python，请确保已激活 conda 环境"
    exit 1
fi

# 安装依赖
echo "安装 Python 依赖..."
pip install -r "$SCRIPT_DIR/server/requirements.txt"
pip install cx_Freeze

# 运行打包脚本
python "$SCRIPT_DIR/build_macos.py" "$@"

echo ""
echo "完成！发布包位于 dist/ 目录"

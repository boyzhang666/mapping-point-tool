#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
映射点数据生成工具 - macOS 打包脚本 (cx_Freeze)

使用方法:
    python build_macos.py          # 打包
    python build_macos.py --clean  # 清理构建文件
"""

import os
import sys
import shutil
import subprocess

# 项目根目录
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(ROOT_DIR, 'frontend')
SERVER_DIR = os.path.join(ROOT_DIR, 'server')
DIST_DIR = os.path.join(ROOT_DIR, 'dist')
BUILD_DIR = os.path.join(ROOT_DIR, 'build')

PLATFORM_NAME = 'macos'
APP_NAME = '映射点'


def run_command(cmd, cwd=None):
    """运行命令并打印输出"""
    print(f"执行: {' '.join(cmd)}")
    result = subprocess.run(cmd, cwd=cwd, capture_output=False)
    if result.returncode != 0:
        print(f"命令执行失败，退出码: {result.returncode}")
        sys.exit(1)


def clean():
    """清理构建文件"""
    print("\n=== 清理构建文件 ===")
    dirs_to_clean = [DIST_DIR, BUILD_DIR]
    for d in dirs_to_clean:
        if os.path.exists(d):
            print(f"删除目录: {d}")
            shutil.rmtree(d)

    # 清理前端构建
    frontend_dist = os.path.join(FRONTEND_DIR, 'dist')
    if os.path.exists(frontend_dist):
        print(f"删除目录: {frontend_dist}")
        shutil.rmtree(frontend_dist)

    print("清理完成!")


def check_dependencies():
    """检查依赖"""
    print("\n=== 检查依赖 ===")

    # 检查 Node.js
    try:
        result = subprocess.run(['node', '--version'], capture_output=True, text=True)
        print(f"Node.js 版本: {result.stdout.strip()}")
    except FileNotFoundError:
        print("错误: 未找到 Node.js，请先安装 Node.js")
        sys.exit(1)

    # 检查 npm
    try:
        result = subprocess.run(['npm', '--version'], capture_output=True, text=True)
        print(f"npm 版本: {result.stdout.strip()}")
    except FileNotFoundError:
        print("错误: 未找到 npm，请先安装 npm")
        sys.exit(1)

    # 检查 cx_Freeze
    try:
        import cx_Freeze
        print(f"cx_Freeze 版本: {cx_Freeze.__version__}")
    except ImportError:
        print("cx_Freeze 未安装，正在安装...")
        run_command([sys.executable, '-m', 'pip', 'install', 'cx_Freeze'])


def build_frontend():
    """构建前端"""
    print("\n=== 构建前端 ===")

    # 安装依赖
    print("安装前端依赖...")
    run_command(['npm', 'install'], cwd=FRONTEND_DIR)

    # 构建
    print("构建前端...")
    run_command(['npm', 'run', 'build'], cwd=FRONTEND_DIR)

    print("前端构建完成!")


def build_backend():
    """使用 cx_Freeze 打包后端"""
    print("\n=== 打包后端 (cx_Freeze) ===")

    # 确保输出目录存在
    os.makedirs(DIST_DIR, exist_ok=True)

    # 运行 cx_Freeze
    run_command([sys.executable, 'setup.py', 'build'], cwd=ROOT_DIR)

    print("后端打包完成!")


def create_distribution():
    """创建最终发布包"""
    print("\n=== 创建发布包 ===")

    # cx_Freeze 输出目录
    cx_output_dir = os.path.join(DIST_DIR, APP_NAME)

    if not os.path.exists(cx_output_dir):
        print(f"错误: cx_Freeze 输出目录不存在 {cx_output_dir}")
        sys.exit(1)

    # 发布目录名
    release_name = f'{APP_NAME}-{PLATFORM_NAME}'
    release_dir = os.path.join(DIST_DIR, release_name)

    # 如果发布目录已存在，删除
    if os.path.exists(release_dir):
        shutil.rmtree(release_dir)

    # 重命名 cx_Freeze 输出目录
    shutil.move(cx_output_dir, release_dir)

    # 复制前端构建文件到 static 目录
    frontend_dist = os.path.join(FRONTEND_DIR, 'dist')
    static_dir = os.path.join(release_dir, 'static')
    if os.path.exists(frontend_dist):
        shutil.copytree(frontend_dist, static_dir)
        print(f"前端文件已复制到: {static_dir}")
    else:
        print(f"警告: 前端构建目录不存在 {frontend_dist}")

    # 确保数据目录存在
    os.makedirs(os.path.join(release_dir, 'data'), exist_ok=True)
    os.makedirs(os.path.join(release_dir, 'template'), exist_ok=True)
    os.makedirs(os.path.join(release_dir, 'propagation'), exist_ok=True)

    # 复制模板文件（如果有）
    template_src = os.path.join(ROOT_DIR, 'template')
    template_dst = os.path.join(release_dir, 'template')
    if os.path.exists(template_src):
        for f in os.listdir(template_src):
            src = os.path.join(template_src, f)
            dst = os.path.join(template_dst, f)
            if os.path.isfile(src) and not f.startswith('.'):
                shutil.copy2(src, dst)
                print(f"复制模板文件: {f}")

    # 创建 README
    readme_content = f"""# 映射点数据生成工具

## 使用说明

1. 在终端中运行 ./{APP_NAME}
2. 程序会自动打开浏览器访问 http://localhost:8000
3. 如果浏览器没有自动打开，请手动访问上述地址

## 目录说明

- `static/` - 前端静态文件（请勿修改）
- `data/` - 映射表数据存储目录
- `template/` - 模板文件存储目录
- `propagation/` - 传播规则存储目录

## 关闭程序

在终端按 Ctrl+C
"""

    with open(os.path.join(release_dir, 'README.txt'), 'w', encoding='utf-8') as f:
        f.write(readme_content)

    # 创建压缩包
    print("创建压缩包...")
    archive_name = f'{release_name}.tar.gz'
    shutil.make_archive(
        os.path.join(DIST_DIR, release_name),
        'gztar',
        DIST_DIR,
        release_name
    )

    print(f"\n发布包创建完成!")
    print(f"位置: {os.path.join(DIST_DIR, archive_name)}")
    print(f"解压目录: {release_dir}")


def main():
    """主函数"""
    print("=" * 50)
    print("映射点数据生成工具 - macOS 打包脚本 (cx_Freeze)")
    print("=" * 50)

    # 检查参数
    if len(sys.argv) > 1 and sys.argv[1] == '--clean':
        clean()
        return

    # 检查依赖
    check_dependencies()

    # 构建前端
    build_frontend()

    # 打包后端
    build_backend()

    # 创建发布包
    create_distribution()

    print("\n" + "=" * 50)
    print("打包完成!")
    print("=" * 50)


if __name__ == '__main__':
    main()

# -*- coding: utf-8 -*-
"""补齐 25 条 Zoom 技能卡的完整英文原文译文，并清理被截断的旧键。

背景：Zoom 插件的 short_description 在 YAML 里跨行折行，早前采集只取了首行，
导致词库键是半句、页面上仍是英文。这里按 artifacts/zoom-prefix-hits.json
的 joined 字段（完整原文）写入译文，并删除等价的截断键。
"""
import io
import json
import os
import sys

import yaml

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DICT = os.path.join(BASE, 'CodexZH', 'app', 'locale', 'skill-interfaces.json')
HITS = os.path.join(BASE, 'artifacts', 'zoom-prefix-hits.json')

TRANSLATIONS = [
    'Zoom 联络中心 Android SDK：用于安卓原生聊天/视频/ZVA/预约回呼集成，以及活动模式、服务生命周期与重连处理。',
    'Zoom 联络中心 iOS SDK：用于 iOS 原生聊天/视频/ZVA/预约回呼集成，以及应用生命周期桥接、重连流程与回呼处理。',
    'Zoom 联络中心 Web SDK：用于网页聊天/视频/活动嵌入、互动事件处理、应用上下文集成与 Smart Embed postMessage 流程。',
    'Zoom 会议 Android 原生应用 SDK：在安卓应用中嵌入 Zoom 会议时使用，涵盖默认/自定义界面、PKCE + SDK 鉴权、加入/发起流程与 Meeting SDK API 集成。',
    'Zoom 会议 Electron 桌面应用 SDK：在 Electron 应用中嵌入 Zoom 会议时使用，涵盖 Node 插件封装、JWT 鉴权、加入/发起流程、设置控制器与原始数据集成。',
    'Zoom 会议 iOS 原生应用 SDK：在 iOS 应用中嵌入 Zoom 会议时使用，涵盖默认/自定义界面、PKCE + SDK 鉴权、使用 ZAK 发起主持以及移动端生命周期处理。',
    'Zoom 会议 Linux SDK：用 C++ 构建无界面会议机器人，支持原始音视频访问、转写、录制与 AI 集成，面向服务端自动化。',
    'Zoom 会议 macOS 原生应用 SDK：在 macOS 应用中嵌入 Zoom 会议时使用，涵盖默认/自定义界面、PKCE + SDK 鉴权、主持发起/加入流程与桌面会议功能控制器。',
    'Zoom 会议 React Native SDK：在 React Native iOS/Android 应用中嵌入 Zoom 会议时使用，涵盖 @zoom/meetingsdk-react-native、JWT 鉴权、加入/发起流程、平台配置与原生桥接排障。',
    'Zoom 会议 Unreal Engine 封装集成：在虚幻项目中通过 C++ 与蓝图封装嵌入 Zoom 会议时使用，并处理封装层到 SDK 的映射问题。',
    'Zoom 会议 Web SDK — 客户端视图：整页式 Zoom 会议体验，保留熟悉的 Zoom 界面。使用 ZoomMtg 全局单例与回调式 API，适合改动最少的快速集成，界面与 Zoom Web Client 一致。',
    'Zoom 会议 Web SDK — 组件视图：可嵌入的 Zoom 会议组件，提供基于 Promise 的 API，集成灵活。适合 React/Vue/Angular 应用与自定义布局，使用 ZoomMtgEmbedded、async/await 模式与可嵌入 UI 容器。',
    'Zoom 会议 Windows SDK：原生 C++ SDK，用于把 Zoom 会议嵌入 Windows 桌面应用。支持基于原始音视频数据的自定义 UI 架构、无界面机器人与会议功能深度集成，包含 SDK 架构模式与 Windows 消息循环处理。',
    'Zoom 视频 SDK Android 原生应用：构建完全自控界面的安卓视频体验时使用，涵盖会话令牌、原始媒体选项与事件驱动的参会者状态。',
    'Zoom 视频 SDK Flutter：在 Flutter 中构建自定义视频会话应用时使用，涵盖 flutter_zoom_videosdk、事件驱动架构、会话生命周期处理与移动平台集成模式。',
    'Zoom 视频 SDK iOS 原生应用：构建完全自控界面的 iOS 视频会话时使用，涵盖基于令牌的会话鉴权与事件驱动的媒体/参会者流程。',
    'Zoom 视频 SDK Linux：C++ 无界面机器人，支持原始音视频采集/注入、Qt/GTK 集成与 Docker 部署。',
    'Zoom 视频 SDK macOS 原生桌面应用：构建自定义 macOS 视频会话时使用，涵盖原生界面控制、令牌化加入与面向桌面的媒体/设备流程。',
    'Zoom 视频 SDK React Native：构建自定义移动端视频会话体验时使用，涵盖 @zoom/react-native-videosdk、事件监听、辅助函数式 API 与后端 JWT 令牌流程。',
    'Zoom 视频 SDK Unity 封装集成：构建基于 Unity 的自定义视频会话体验时使用，并把 Unity 场景/UI 状态映射到 Video SDK 事件。',
    'Zoom 视频 SDK Web：面向浏览器的 JavaScript/TypeScript 视频会话集成，支持实时通信、屏幕共享、录制与实时转写。',
    'Zoom 视频 SDK Windows：C++ 视频会话集成，支持原始音视频采集、屏幕共享、录制与实时通信。',
    'Zoom 虚拟坐席 Android 集成（WebView）：用于 Java/Kotlin 桥接回调、原生 URL 处理、support_handoff 转接与生命周期安全的嵌入。',
    'Zoom 虚拟坐席 iOS 集成（WKWebView）：用于 Swift/Objective-C 脚本注入、消息处理器、support_handoff 转接与 URL 路由策略。',
    'Zoom 虚拟坐席 Web 嵌入 SDK：用于按活动或入口 ID 发起聊天、事件驱动控制、用户上下文更新与符合 CSP 的安全部署。',
]


def live_descriptions(root):
    seen = set()
    for dirpath, dirnames, filenames in os.walk(root):
        if 'openai.yaml' in filenames and os.path.basename(dirpath).lower() == 'agents':
            p = os.path.join(dirpath, 'openai.yaml')
            try:
                with io.open(p, encoding='utf-8') as f:
                    data = yaml.safe_load(f) or {}
            except Exception:
                continue
            iface = data.get('interface') if isinstance(data, dict) else None
            if isinstance(iface, dict):
                desc = iface.get('short_description')
                if isinstance(desc, str):
                    seen.add(desc)
    return seen


def main():
    hits = json.load(io.open(HITS, encoding='utf-8'))
    if len(hits) != len(TRANSLATIONS):
        sys.exit('entry count mismatch: hits=%d translations=%d' % (len(hits), len(TRANSLATIONS)))

    doc = json.load(io.open(DICT, encoding='utf-8'))
    interfaces = doc['interfaces']
    live = live_descriptions(os.path.join(os.path.expanduser('~'), '.codex'))

    added, dropped, kept = 0, [], []
    for hit, zh in zip(hits, TRANSLATIONS):
        joined, prefix = hit['joined'], hit['prefix']
        if not joined.startswith(prefix[:60]):
            sys.exit('unexpected prefix for: ' + joined)
        if joined in live:
            pass  # 原文仍在使用，正常
        interfaces[joined] = zh
        added += 1
        if prefix != joined and prefix in interfaces:
            if prefix in live:
                kept.append(prefix)
            else:
                del interfaces[prefix]
                dropped.append(prefix)

    doc['interfaces'] = dict(sorted(interfaces.items(), key=lambda kv: kv[0].lower()))
    doc['count'] = len(doc['interfaces'])
    with io.open(DICT, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
        f.write('\n')

    print('added', added, 'dropped', len(dropped), 'kept-unused-prefix', len(kept), 'count', doc['count'])
    for p in kept:
        print('kept (still live elsewhere):', p[:60])


if __name__ == '__main__':
    main()

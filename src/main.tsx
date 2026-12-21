import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App as AntApp, ConfigProvider, theme } from "antd";
import zhCN from "antd/locale/zh_CN";
import { App } from "./App";
import "./styles/global.css";
import "./styles/navigation.css";
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: theme.darkAlgorithm,
        token: {
          colorPrimary: "#b798ec",
          colorBgBase: "#211F2A",
          colorBgContainer: "#302C3B",
          colorText: "#E8E1F0",
          borderRadius: 8,
          fontFamily: "Inter, Microsoft YaHei, sans-serif",
          controlHeight: 40,
        },
      }}
    >
      <AntApp>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AntApp>
    </ConfigProvider>
  </React.StrictMode>,
);

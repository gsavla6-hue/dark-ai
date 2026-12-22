"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("darkai", {
  getState: () => ipcRenderer.invoke("state:get"),
  saveSettings: (s) => ipcRenderer.invoke("settings:save", s),
  clearSecrets: () => ipcRenderer.invoke("settings:clearSecrets"),
  testLocal: (kind) => ipcRenderer.invoke("local:test", kind),
  testCloud: (kind) => ipcRenderer.invoke("cloud:test", kind),
  consumeDemoUse: (kind) => ipcRenderer.invoke("demo:consume", kind),
  sendChat: (req) => ipcRenderer.invoke("chat:send", req),
  onChatChunk: (cb) => ipcRenderer.on("chat:chunk", (_e, data) => cb(data)),
  activateLicense: (key) => ipcRenderer.invoke("license:activate", key),
  adminLogin: (username, password) => ipcRenderer.invoke("license:admin-login", username, password),
  deactivateLicense: () => ipcRenderer.invoke("license:deactivate"),
  chooseWorkspace: () => ipcRenderer.invoke("workspace:choose"),
  listWorkspace: () => ipcRenderer.invoke("workspace:list"),
  readWorkspaceFile: (rel) => ipcRenderer.invoke("workspace:read", rel),
  writeWorkspaceFile: (rel, content) => ipcRenderer.invoke("workspace:write", rel, content),
  runCommand: (id) => ipcRenderer.invoke("command:run", id),
  addMemory: (note) => ipcRenderer.invoke("memory:add", note),
  clearMemory: () => ipcRenderer.invoke("memory:clear"),
  saveExport: (name, content) => ipcRenderer.invoke("export:save", name, content),
  openExternal: (url) => ipcRenderer.invoke("shell:open", url),
  copyText: (text) => ipcRenderer.invoke("clipboard:write", text),
  generateImage: (req) => ipcRenderer.invoke("image:generate", req),
  editImage: (req) => ipcRenderer.invoke("image:edit", req),
  writeWorkspaceBinary: (rel, base64) => ipcRenderer.invoke("workspace:writeBinary", rel, base64),
  saveExportBinary: (name, base64) => ipcRenderer.invoke("export:saveBinary", name, base64)
});

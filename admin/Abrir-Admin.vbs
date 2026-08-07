' Deu Negocio Admin — launcher silencioso (sem janela preta)
Option Explicit

Dim sh, fso, app, nw, data, helper, cmd
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

app = "F:\Meus documentos\Ade\Nova pasta\Deu Negocio\admin"
nw = app & "\node_modules\nw\nwjs-v0.92.0-win-x64\nw.exe"
data = app & "\.nw-userdata"
helper = app & "\mostrar-janela.ps1"

If Not fso.FileExists(nw) Then
  MsgBox "nw.exe nao encontrado." & vbCrLf & "Rode npm install na pasta admin.", 16, "Deu Negocio"
  WScript.Quit 1
End If

' Encerra instancias anteriores (oculto)
sh.Run "cmd /c taskkill /F /IM nw.exe >nul 2>&1", 0, True
WScript.Sleep 500

' Abre o app (janela normal do NW.js, sem console)
sh.CurrentDirectory = app
sh.Run """" & nw & """ """ & app & """ --user-data-dir=""" & data & """", 1, False

' Forca a janela oculta a aparecer (PowerShell sem tela preta)
If fso.FileExists(helper) Then
  cmd = "powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & helper & """"
  sh.Run cmd, 0, False
End If

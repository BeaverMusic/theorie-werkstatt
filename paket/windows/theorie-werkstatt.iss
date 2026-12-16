; Installer für Windows (Inno Setup 6). Baut aus dem vorbereiteten Ordner
; build\windows (Unterordner python\ und programm\) die Datei
; dist\Theorie-Werkstatt-<Version>-Setup.exe.
;
;   iscc /DAppVersion=0.1 paket\windows\theorie-werkstatt.iss
;
; Normalerweise erledigt das paket/windows/build_windows.py.
; Wichtig: Diese Datei als „UTF-8 mit BOM“ speichern, sonst werden Umlaute falsch.

#ifndef AppVersion
  #define AppVersion "0.0"
#endif
#ifndef Quelle
  #define Quelle "..\..\build\windows"
#endif
#define AppName "Theorie-Werkstatt"

[Setup]
AllowNoIcons=yes
; Feste Kennung der App. Nie ändern, sonst erkennt Windows Updates nicht als dieselbe App
AppId={{0B0A4DB1-3F86-484F-9FE8-629C751C4860}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=BeaverMusic
AppPublisherURL=https://github.com/BeaverMusic/theorie-werkstatt
VersionInfoDescription=Installation von {#AppName}
; Ohne Administratorrechte nach %LOCALAPPDATA%\Programs; im Assistenten umschaltbar
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=no
OutputDir=..\..\dist
OutputBaseFilename=Theorie-Werkstatt-{#AppVersion}-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\TheorieWerkstatt.ico
SetupIconFile={#Quelle}\TheorieWerkstatt.ico
ShowLanguageDialog=no

; Läuft die App beim Update noch, sie notfalls beenden (sie hat vorher gespeichert) - neu gestartet wird sie über [Run]
CloseApplications=force
RestartApplications=no

[Languages]
Name: "de"; MessagesFile: "compiler:Languages\German.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "{#Quelle}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\python\pythonw.exe"; Parameters: """{app}\programm\theorie_werkstatt.py"""; WorkingDir: "{app}"; IconFilename: "{app}\TheorieWerkstatt.ico"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\python\pythonw.exe"; Parameters: """{app}\programm\theorie_werkstatt.py"""; WorkingDir: "{app}"; Tasks: desktopicon; IconFilename: "{app}\TheorieWerkstatt.ico"

[Run]
Filename: "{app}\python\pythonw.exe"; Parameters: """{app}\programm\theorie_werkstatt.py"""; WorkingDir: "{app}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent
; Nach einem stillen Update (aus der App heraus) die neue Version starten, als der Benutzer und nicht als
; Administrator, und ohne neues Fenster: Das noch offene Fenster verbindet sich von selbst neu
Filename: "{app}\python\pythonw.exe"; Parameters: """{app}\programm\theorie_werkstatt.py"" --kein-fenster"; WorkingDir: "{app}"; Flags: nowait skipifnotsilent runasoriginaluser

[InstallDelete]
; Bei einem Update den alten Programmordner vorher leeren, sonst bleiben Dateien liegen,
; die es in der neuen Version nicht mehr gibt
Type: filesandordirs; Name: "{app}\programm"

[UninstallDelete]
; Dateien, die erst beim Betrieb entstehen (Zwischendateien von Python, Updates)
Type: filesandordirs; Name: "{app}\programm"
// Native launcher for the Starfighter Windows packages.
#ifdef _WIN64
#define PLATFORM_TIP L"无法启动。请确认系统为 64 位 Windows 10 或 11，并完整解压游戏文件。"
#else
#define PLATFORM_TIP L"无法启动。请确认系统为 Windows 7 SP1 或更高版本，并完整解压游戏文件。"
#endif
#define _WIN32_WINNT 0x0601
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shellapi.h>
#include <shlwapi.h>
static WCHAR folder[MAX_PATH],game[MAX_PATH],page[MAX_PATH],command[MAX_PATH+48];
static STARTUPINFOW startup; static PROCESS_INFORMATION process;
static DWORD launch(BOOL check){
 DWORD result=2,length=GetModuleFileNameW(NULL,folder,MAX_PATH);
 if(!length||length>=MAX_PATH||!PathRemoveFileSpecW(folder)||!PathAppendW(folder,L"游戏文件\\程序")||!PathCombineW(game,folder,L"StarStrike.exe")||!PathCombineW(page,folder,L"resources\\app\\index.html")||!PathFileExistsW(game)||!PathFileExistsW(page)){
  if(!check)MessageBoxW(NULL,L"请先完整解压到较短的路径，再双击「启动星穹战机」。启动程序和「游戏文件」必须放在一起。",L"星穹战机",MB_OK|MB_ICONWARNING); return 1;
 }
 lstrcpyW(command,L"\"");lstrcatW(command,game);lstrcatW(command,check?L"\" --nova-sunchase-check":L"\"");
 startup.cb=sizeof(startup);
 if(check){startup.dwFlags=STARTF_USESTDHANDLES;startup.hStdInput=GetStdHandle(STD_INPUT_HANDLE);startup.hStdOutput=GetStdHandle(STD_OUTPUT_HANDLE);startup.hStdError=GetStdHandle(STD_ERROR_HANDLE);}
 if(!CreateProcessW(game,command,NULL,NULL,check,0,NULL,folder,&startup,&process)){if(!check)MessageBoxW(NULL,PLATFORM_TIP,L"星穹战机",MB_OK|MB_ICONWARNING);return 1;}
 CloseHandle(process.hThread);if(check&&WaitForSingleObject(process.hProcess,45000)==WAIT_OBJECT_0)GetExitCodeProcess(process.hProcess,&result);CloseHandle(process.hProcess);return check?result:0;
}
void WINAPI WinMainCRTStartup(void){int count;LPWSTR*args=CommandLineToArgvW(GetCommandLineW(),&count);BOOL check=args&&count==2&&!lstrcmpW(args[1],L"--nova-sunchase-check");if(args)LocalFree(args);ExitProcess(launch(check));}

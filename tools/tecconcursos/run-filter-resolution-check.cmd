@echo off
setlocal

set SCRIPT_DIR=%~dp0
set COMMON_ARGS=--limit 10 --examples 0 --official-limit 40 --facet-limit-per-kind 50

echo Running main filter resolution check...
call "%SCRIPT_DIR%evaluate-filter-resolution.cmd" ^
  --query "BB" ^
  --query "Receita Federal" ^
  --query "Petrobras" ^
  --query "Bacen" ^
  %COMMON_ARGS% %*

if errorlevel 1 exit /b %errorlevel%

echo.
echo Running complementary filter resolution check...
call "%SCRIPT_DIR%evaluate-filter-resolution.cmd" ^
  --query "SRFB" ^
  --query "Transpetro" ^
  --query "PBIO" ^
  --query "Petrobras Distribuidora" ^
  --query "BBTS" ^
  %COMMON_ARGS% %*

exit /b %errorlevel%

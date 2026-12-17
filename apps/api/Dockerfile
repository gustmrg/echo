FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src
COPY global.json Directory.Build.props ./
COPY Echo.API/Echo.API.csproj Echo.API/packages.lock.json Echo.API/
RUN dotnet restore Echo.API/Echo.API.csproj --locked-mode
COPY Echo.API/ Echo.API/
RUN dotnet publish Echo.API/Echo.API.csproj -c Release -o /app/publish --no-restore /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
USER $APP_UID
WORKDIR /app
EXPOSE 8080
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "Echo.API.dll"]

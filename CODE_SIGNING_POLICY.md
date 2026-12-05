# BetaCat Windows code signing

The release workflow builds `BetaCat.exe` and the NSIS installer from this repository. Signing is optional and requires the release maintainer to configure `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG` and the `SIGNPATH_API_TOKEN` secret. For release signing, set `SIGNPATH_RELEASE_ENABLED` to `true`. A build without these credentials produces unsigned artifacts.

Check a downloaded installer's Authenticode signature with PowerShell:

```powershell
Get-AuthenticodeSignature .\BetaCat-V5.1.9_r01-x64-setup.exe
```

See the [release workflow](.github/workflows/release.yml) for the build and signature verification steps.

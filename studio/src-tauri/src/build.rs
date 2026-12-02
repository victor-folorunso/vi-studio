//! Android / iOS store builds with Expo Application Services (EAS).
//!
//! `build_prepare` turns the app's `config:` (read by the compiler's `appManifest`) into the Expo
//! project's `app.json`, writes `eas.json` and `.easignore`, and returns the folder to build in.
//! Studio then runs `eas build` in a terminal there, so Expo sign-in, keystore and Apple prompts
//! stay interactive. Builds run in Expo's cloud: no Android Studio or Mac needed.
//!
//! Build numbers are never kept here: `appVersionSource: remote` + `autoIncrement` lets EAS
//! count them up on every store build.

use crate::project::{current_root, display_path, resolve_inside, ProjectState};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::fs;
use std::path::Path;
use tauri::State;

#[derive(Deserialize)]
pub struct Splash {
    color: String,
    image: Option<String>,
}

#[derive(Deserialize)]
pub struct Manifest {
    name: String,
    id: String,
    version: String,
    slug: String,
    icon: Option<String>,
    splash: Option<Splash>,
}

const EAS_JSON: &str = r#"{
  "cli": { "version": ">= 16.0.0", "appVersionSource": "remote" },
  "build": {
    "production": { "autoIncrement": true, "android": { "buildType": "app-bundle" } },
    "preview": { "distribution": "internal", "android": { "buildType": "apk" } }
  },
  "submit": { "production": {} }
}
"#;

const EASIGNORE: &str = "node_modules/\n.expo/\nweb-build/\ndist/\n";

fn obj<'a>(v: &'a mut Value, key: &str) -> &'a mut Map<String, Value> {
    let m = v.as_object_mut().expect("object");
    let e = m.entry(key.to_string()).or_insert_with(|| json!({}));
    if !e.is_object() {
        *e = json!({});
    }
    e.as_object_mut().unwrap()
}

/// Make sure an asset the config names is in the Expo project; returns its `./path`.
fn asset(root: &Path, expo: &Path, rel: &str) -> Result<String, String> {
    let rel = rel.trim_start_matches(['/', '\\']).replace('\\', "/");
    let src = resolve_inside(root, &rel)?;
    if !src.is_file() {
        return Err(format!("The config names {rel}, but that file doesn't exist."));
    }
    let dst = expo.join(&rel);
    if let Some(p) = dst.parent() {
        fs::create_dir_all(p).map_err(|e| e.to_string())?;
    }
    fs::copy(&src, &dst).map_err(|e| e.to_string())?;
    Ok(format!("./{rel}"))
}

/// Write the store identity into app.json (keeping everything else, e.g. the EAS project id).
pub fn apply_manifest(app_json: &str, m: &Manifest, icon: Option<String>, splash_image: Option<String>) -> Result<String, String> {
    let mut v: Value = serde_json::from_str(app_json).map_err(|e| format!("app.json: {e}"))?;
    if !v.is_object() {
        v = json!({});
    }
    let expo = obj(&mut v, "expo");
    expo.insert("name".into(), json!(m.name));
    expo.insert("slug".into(), json!(m.slug));
    expo.insert("version".into(), json!(m.version));
    if let Some(i) = &icon {
        expo.insert("icon".into(), json!(i));
    }
    if let Some(s) = &m.splash {
        let mut sp = json!({ "backgroundColor": s.color, "resizeMode": "contain" });
        if let Some(img) = &splash_image {
            sp["image"] = json!(img);
        }
        expo.insert("splash".into(), sp);
    }
    let mut v2 = Value::Object(expo.clone());
    {
        let android = obj(&mut v2, "android");
        android.insert("package".into(), json!(m.id));
        if let Some(i) = &icon {
            // The app's own icon replaces the template's layered one.
            let bg = m.splash.as_ref().map(|s| s.color.clone()).unwrap_or_else(|| "#FFFFFF".into());
            android.insert("adaptiveIcon".into(), json!({ "foregroundImage": i, "backgroundColor": bg }));
        }
    }
    obj(&mut v2, "ios").insert("bundleIdentifier".into(), json!(m.id));
    v["expo"] = v2;
    serde_json::to_string_pretty(&v).map(|s| s + "\n").map_err(|e| e.to_string())
}

#[tauri::command]
pub fn build_prepare(state: State<ProjectState>, manifest: Manifest) -> Result<String, String> {
    let root = current_root(&state)?;
    let expo = root.join(".vi").join("expo");
    if !expo.join("package.json").is_file() {
        return Err("Start the preview once first, so the app's Expo project exists.".into());
    }
    crate::preview::sync_assets(&root, &expo).map_err(|e| e.to_string())?;
    let icon = manifest.icon.as_deref().map(|p| asset(&root, &expo, p)).transpose()?;
    let splash_image = manifest.splash.as_ref().and_then(|s| s.image.as_deref()).map(|p| asset(&root, &expo, p)).transpose()?;

    let app_path = expo.join("app.json");
    let current = fs::read_to_string(&app_path).unwrap_or_else(|_| "{}".into());
    let next = apply_manifest(&current, &manifest, icon, splash_image)?;
    fs::write(&app_path, next).map_err(|e| e.to_string())?;
    let eas = expo.join("eas.json");
    if !eas.is_file() {
        fs::write(&eas, EAS_JSON).map_err(|e| e.to_string())?;
    }
    fs::write(expo.join(".easignore"), EASIGNORE).map_err(|e| e.to_string())?;
    Ok(display_path(&expo))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn manifest_goes_into_app_json() {
        let m = Manifest {
            name: "My Shop".into(),
            id: "com.acme.shop".into(),
            version: "1.2.0".into(),
            slug: "my-shop".into(),
            icon: Some("assets/icon.png".into()),
            splash: Some(Splash { color: "#FFFFFF".into(), image: Some("assets/splash.png".into()) }),
        };
        let start = r#"{"expo":{"name":"vi-preview","orientation":"portrait","extra":{"eas":{"projectId":"abc"}},"android":{"predictiveBackGestureEnabled":false}}}"#;
        let out = apply_manifest(start, &m, Some("./assets/icon.png".into()), Some("./assets/splash.png".into())).unwrap();
        let v: Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["expo"]["name"], "My Shop");
        assert_eq!(v["expo"]["slug"], "my-shop");
        assert_eq!(v["expo"]["version"], "1.2.0");
        assert_eq!(v["expo"]["orientation"], "portrait");
        assert_eq!(v["expo"]["extra"]["eas"]["projectId"], "abc");
        assert_eq!(v["expo"]["android"]["package"], "com.acme.shop");
        assert_eq!(v["expo"]["android"]["predictiveBackGestureEnabled"], false);
        assert_eq!(v["expo"]["android"]["adaptiveIcon"]["foregroundImage"], "./assets/icon.png");
        assert_eq!(v["expo"]["ios"]["bundleIdentifier"], "com.acme.shop");
        assert_eq!(v["expo"]["splash"]["image"], "./assets/splash.png");
    }
}

//! Turns perception/profiles/*.json into Rust constants, so the profiles stay the only place where species numbers live.
use serde_json::Value;
use std::{env, fmt::Write, fs, path::Path};

fn rust(v: &Value) -> Option<(String, String)> {
    match v {
        Value::Number(n) => Some(("f32".into(), format!("{:?}f32", n.as_f64()? as f32))),
        Value::Array(a) => {
            let parts: Vec<_> = a.iter().map(rust).collect::<Option<_>>()?;
            let ty = format!("[{}; {}]", parts.first()?.0, parts.len());
            Some((ty, format!("[{}]", parts.iter().map(|p| p.1.clone()).collect::<Vec<_>>().join(", "))))
        }
        _ => None,
    }
}
fn screaming(s: &str) -> String {
    s.chars().flat_map(|c| if c.is_uppercase() { vec!['_', c] } else { vec![c.to_ascii_uppercase()] }).collect()
}
fn main() {
    let dir = "../perception/profiles";
    println!("cargo:rerun-if-changed={dir}");
    println!("cargo:rerun-if-changed=../perception/shaders/tte_perception.glslh");
    let mut out = String::new();
    for id in ["dog", "honeybee"] {
        let j: Value = serde_json::from_str(&fs::read_to_string(format!("{dir}/{id}.json")).unwrap()).unwrap();
        writeln!(out, "pub mod {id} {{").unwrap();
        for (k, p) in j["parameters"].as_object().unwrap() {
            let v = &p["value"];
            if let Some((ty, val)) = rust(v) {
                writeln!(out, "pub const {}: {ty} = {val};", screaming(k)).unwrap();
            } else if let Some(o) = v.as_object() {
                for (k2, v2) in o {
                    let (ty, val) = rust(v2).unwrap();
                    writeln!(out, "pub const {}_{}: {ty} = {val};", screaming(k), screaming(k2)).unwrap();
                }
            }
        }
        for preset in ["research", "cinematic"] {
            let (ty, val) = rust(&j["presets"][preset]["blurScale"]["value"]).unwrap();
            writeln!(out, "pub const BLUR_{}: {ty} = {val};", preset.to_uppercase()).unwrap();
        }
        writeln!(out, "}}").unwrap();
    }
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("profiles.rs"), out).unwrap();
}

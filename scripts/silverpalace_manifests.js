const {writeFileSync} = require('fs');
const {createHash} = require('crypto');

// Silver Palace has no list of files we could download, its official launcher installs and updates the game.
// We only ever download that launcher's installer. It puts the launcher in C:\Program Files\SilverPalaceLauncherGlobal, so exe_filename is relative to drive C: of the prefix.
// Launcher.exe stays in place across launcher updates and starts the newest version, the program itself lives in a folder named after its version.
let DOWNLOAD = "https://hestore.elementagames.com/api/he/download?appId=sdk_launchen_prod&source=KHNpZ21vYnx8KQ&platform=global_prod";
let runner = "11.0-20-proton-dw";
let outpath = `${__dirname}/generated/silverpalace_global.json`;
// Artwork from the official website (background) and launcher (cover, icon)
let images = "https://raw.githubusercontent.com/RARAGISAN/game-manifests/main/images/silverpalace_global";

// Download button on the website redirects to the current version. Manifest gets the address of that version, so its size and hash stay right after the next one is out.
async function queryInstaller() {
    let rsp = await fetch(DOWNLOAD);
    if (rsp.status !== 200) throw new Error(`${DOWNLOAD} returned ${rsp.status}`);
    let url = new URL(rsp.url);
    let filename = url.pathname.split("/").pop();
    if (!url.hostname.endsWith(".elementagames.com") || !/^SilverPalace_[\d._]+\.exe$/.test(filename)) throw new Error(`Unexpected installer address ${url}`);
    let data = Buffer.from(await rsp.arrayBuffer());
    if (data.length < 1024 * 1024 || data.toString("latin1", 0, 2) !== "MZ") throw new Error("Official installer is not a Windows program");
    return {url: `${url.origin}${url.pathname}`, path: `installer/${filename}`, size: `${data.length}`, hash: createHash("md5").update(data).digest("hex")};
}

async function generateManifest() {
    let installer = await queryInstaller();
    let assetcfg = {game_icon: `${images}/icon.png`, game_background: `${images}/background.jpg`, game_cover: `${images}/cover.jpg`, game_live_background: ""};

    // Launcher updates itself and the game, version is constant so MyGachaLauncher never offers an update of its own.
    return {
        version: 1,
        display_name: "Silver Palace (Global)",
        biz: "silverpalace_global",
        latest_version: "launcher",
        game_versions: [{
            metadata: {versioned_name: "Silver Palace (Global)", version: "launcher", download_mode: "DOWNLOAD_MODE_MULTIFILE", game_hash: "",
                index_file: "",
                res_list_url: "",
                diff_list_url: {game: "", en_us: "", zh_cn: "", ja_jp: "", ko_kr: ""}
            },
            assets: assetcfg,
            game: {
                full: [{file_url: installer.url, compressed_size: installer.size, decompressed_size: installer.size, file_hash: installer.hash, file_path: installer.path, region_code: ""}],
                diff: []
            },
            audio: {full: [], diff: []}
        }],
        paths: {audio_pkg_res_dir: "", installer_filename: installer.path, exe_filename: "Program Files/SilverPalaceLauncherGlobal/Launcher.exe", installation_dir: "", screenshot_dir: "", screenshot_dir_relative_to: "game_dir"},
        assets: assetcfg,
        telemetry_hosts: [],
        extra: {
            fps_unlock_options: [],
            graphics_api_options: {default: "", options: [{value: "", name: ""}]},
            switches: {fps_unlocker: false, jadeite: false, xxmi: false, graphics_api: false},
            compat_overrides: {
                install_to_prefix: false,
                disable_protonfixes: false,
                protonfixes_id: "",
                protonfixes_store: "",
                stub_wintrust: false,
                block_first_req: false,
                // Makes the install directory drive S:, so the game (115 GB) can go there instead of into the prefix
                proton_compat_config: ["gamedrive"],
                override_runner: {
                    linux: {enabled: true, runner_version: runner},
                    macos: {enabled: false, runner_version: ""}
                },
                min_runner_versions: [runner],
                winetricks_verbs: []
            },
            steam_import_config: {enabled: false, steam_appid_txt: "", steam_api_dll: ""},
            preload: {}
        }
    };
}

generateManifest().then(r => writeFileSync(outpath, JSON.stringify(r, null, 2), {encoding: "utf8"}));

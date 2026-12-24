const {
  IOSConfig,
  withDangerousMod,
  withInfoPlist,
  withXcodeProject,
} = require('@expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

const COPY_FILES = [
  'AldusDuoHinge.h',
  'AldusDuoHinge.m',
  'AppDelegate.swift',
  'SceneDelegate.swift',
];

module.exports = function withDuoHinge(config) {
  config = withInfoPlist(config, (mod) => {
    mod.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
          },
        ],
      },
    };
    return mod;
  });

  config = withDangerousMod(config, [
    'ios',
    async (mod) => {
      const projectName = mod.modRequest.projectName || 'Aldus';
      const srcDir = path.join(__dirname, 'duo-hinge');
      const destDir = path.join(mod.modRequest.platformProjectRoot, projectName);
      fs.mkdirSync(destDir, { recursive: true });
      for (const file of COPY_FILES) {
        fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
      }
      return mod;
    },
  ]);

  config = withXcodeProject(config, (mod) => {
    const projectName = mod.modRequest.projectName || 'Aldus';
    IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
      filepath: `${projectName}/AldusDuoHinge.m`,
      groupName: projectName,
      project: mod.modResults,
    });
    IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
      filepath: `${projectName}/SceneDelegate.swift`,
      groupName: projectName,
      project: mod.modResults,
    });
    return mod;
  });

  return config;
};

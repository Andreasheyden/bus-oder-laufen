// Nimmt Siri.swift in die iOS-App auf. Das Projekt steht auf Deutsch, damit Siri die Sätze darin als deutsche versteht.
const fs = require('fs');
const path = require('path');
const { IOSConfig, withXcodeProject } = require('expo/config-plugins');

module.exports = config => {
  const mitSiri = IOSConfig.XcodeProjectFile.withBuildSourceFile(config, {
    filePath: 'Siri.swift',
    contents: fs.readFileSync(path.join(__dirname, 'Siri.swift'), 'utf8'),
    overwrite: true,
  });
  return withXcodeProject(mitSiri, projekt => {
    const { firstProject } = projekt.modResults.getFirstProject();
    firstProject.developmentRegion = 'de';
    firstProject.knownRegions = ['de', 'Base'];
    return projekt;
  });
};

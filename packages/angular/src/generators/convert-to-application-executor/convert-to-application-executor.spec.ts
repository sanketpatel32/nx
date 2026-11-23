import {
  addProjectConfiguration,
  logger,
  readProjectConfiguration,
  type TargetConfiguration,
  type Tree,
} from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { convertToApplicationExecutor } from './convert-to-application-executor';

function readTargets(tree: Tree, projectName: string) {
  const { targets } = readProjectConfiguration(tree, projectName);
  if (!targets) {
    throw new Error(`Project "${projectName}" has no targets.`);
  }
  return targets;
}

function readConfigurations(target: TargetConfiguration) {
  if (!target.configurations) {
    throw new Error('Target has no configurations.');
  }
  return target.configurations;
}

describe('convert-to-application-executor generator', () => {
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    vi.spyOn(logger, 'info').mockImplementation(() => {});
    vi.spyOn(logger, 'warn').mockImplementation(() => {});
  });

  it.each`
    executor                                           | expected
    ${'@angular-devkit/build-angular:browser'}         | ${'@angular/build:application'}
    ${'@angular-devkit/build-angular:browser-esbuild'} | ${'@angular/build:application'}
    ${'@nx/angular:webpack-browser'}                   | ${'@nx/angular:application'}
    ${'@nx/angular:browser-esbuild'}                   | ${'@nx/angular:application'}
  `(
    'should replace "$executor" with "$expected"',
    async ({ executor, expected }) => {
      addProjectConfiguration(tree, 'app1', {
        root: 'app1',
        projectType: 'application',
        targets: { build: { executor } },
      });

      await convertToApplicationExecutor(tree, {});

      const project = readProjectConfiguration(tree, 'app1');
      expect(project.targets?.build.executor).toBe(expected);
    }
  );

  it('should not convert the target when using a custom webpack config', async () => {
    addProjectConfiguration(tree, 'app1', {
      root: 'app1',
      projectType: 'application',
      targets: {
        build: {
          executor: '@nx/angular:webpack-browser',
          options: {
            customWebpackConfig: {
              path: 'app1/webpack.config.js',
            },
          },
        },
      },
    });

    await convertToApplicationExecutor(tree, {});

    const project = readProjectConfiguration(tree, 'app1');
    expect(project.targets?.build.executor).toBe('@nx/angular:webpack-browser');
    expect(project.targets?.build.options.customWebpackConfig).toStrictEqual({
      path: 'app1/webpack.config.js',
    });
  });

  it('should rename "main" to "browser"', async () => {
    addProjectConfiguration(tree, 'app1', {
      root: 'app1',
      projectType: 'application',
      targets: {
        build: {
          executor: '@angular-devkit/build-angular:browser',
          options: {
            main: 'app1/main.ts',
          },
        },
      },
    });

    await convertToApplicationExecutor(tree, {});

    const { build } = readTargets(tree, 'app1');
    expect(build.options.browser).toBe('app1/main.ts');
    expect(build.options.main).toBeUndefined();
  });

  it('should rename "ngswConfigPath" to "serviceWorker"', async () => {
    addProjectConfiguration(tree, 'app1', {
      root: 'app1',
      projectType: 'application',
      targets: {
        build: {
          executor: '@angular-devkit/build-angular:browser',
          options: {
            ngswConfigPath: 'app1/ngsw-config.json',
          },
        },
      },
    });

    await convertToApplicationExecutor(tree, {});

    const { build } = readTargets(tree, 'app1');
    expect(build.options.serviceWorker).toBe('app1/ngsw-config.json');
    expect(build.options.ngswConfigPath).toBeUndefined();
  });

  it('should convert a string value for "polyfills" to an array', async () => {
    addProjectConfiguration(tree, 'app1', {
      root: 'app1',
      projectType: 'application',
      targets: {
        build: {
          executor: '@angular-devkit/build-angular:browser',
          options: {
            polyfills: 'zone.js',
          },
        },
      },
    });

    await convertToApplicationExecutor(tree, {});

    const project = readProjectConfiguration(tree, 'app1');
    expect(project.targets?.build.options.polyfills).toStrictEqual(['zone.js']);
  });

  it('should update "outputs"', async () => {
    addProjectConfiguration(tree, 'app1', {
      root: 'app1',
      projectType: 'application',
      targets: {
        build: {
          executor: '@angular-devkit/build-angular:browser',
          outputs: ['{options.outputPath}'],
          options: {
            outputPath: 'dist/app1',
            resourcesOutputPath: 'media',
          },
        },
      },
    });

    await convertToApplicationExecutor(tree, {});

    const project = readProjectConfiguration(tree, 'app1');
    expect(project.targets?.build.outputs).toStrictEqual([
      '{options.outputPath.base}',
    ]);
  });

  it('should replace "outputPath" to string if "resourcesOutputPath" is set to "media"', async () => {
    addProjectConfiguration(tree, 'app1', {
      root: 'app1',
      projectType: 'application',
      targets: {
        build: {
          executor: '@angular-devkit/build-angular:browser',
          options: {
            outputPath: 'dist/app1',
            resourcesOutputPath: 'media',
          },
        },
      },
    });

    await convertToApplicationExecutor(tree, {});

    const project = readProjectConfiguration(tree, 'app1');
    const { outputPath, resourcesOutputPath } = project.targets?.build?.options;
    expect(outputPath).toStrictEqual({ base: 'dist/app1' });
    expect(resourcesOutputPath).toBeUndefined();
  });

  it('should set "outputPath.media" if "resourcesOutputPath" is set and is not "media"', async () => {
    addProjectConfiguration(tree, 'app1', {
      root: 'app1',
      projectType: 'application',
      targets: {
        build: {
          executor: '@angular-devkit/build-angular:browser',
          options: {
            outputPath: 'dist/app1',
            resourcesOutputPath: 'resources',
          },
        },
      },
    });

    await convertToApplicationExecutor(tree, {});

    const project = readProjectConfiguration(tree, 'app1');
    const { outputPath, resourcesOutputPath } = project.targets?.build?.options;
    expect(outputPath).toStrictEqual({ base: 'dist/app1', media: 'resources' });
    expect(resourcesOutputPath).toBeUndefined();
  });

  it('should remove "browser" portion from "outputPath"', async () => {
    addProjectConfiguration(tree, 'app1', {
      root: 'app1',
      projectType: 'application',
      targets: {
        build: {
          executor: '@angular-devkit/build-angular:browser',
          options: {
            outputPath: 'dist/app1/browser',
            resourcesOutputPath: 'resources',
          },
        },
      },
    });

    await convertToApplicationExecutor(tree, {});

    const project = readProjectConfiguration(tree, 'app1');
    expect(project.targets?.build.options.outputPath).toStrictEqual({
      base: 'dist/app1',
      media: 'resources',
    });
  });

  it('should remove unsupported options', async () => {
    addProjectConfiguration(tree, 'app1', {
      root: 'app1',
      projectType: 'application',
      targets: {
        build: {
          executor: '@angular-devkit/build-angular:browser',
          options: {},
          configurations: {
            development: {
              buildOptimizer: false,
              vendorChunk: true,
              commonChunk: true,
            },
          },
        },
      },
    });

    await convertToApplicationExecutor(tree, {});

    const { development } = readConfigurations(readTargets(tree, 'app1').build);
    expect(development.buildOptimizer).toBeUndefined();
    expect(development.vendorChunk).toBeUndefined();
    expect(development.commonChunk).toBeUndefined();
  });
});

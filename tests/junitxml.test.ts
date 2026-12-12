import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  findTestCasesFromJunitXml,
  groupTestCasesByTestFile,
  parseJunitXml,
  parseTestReportFiles,
  type TestCase,
} from '../src/junitxml.js'

describe('parseTestReportFiles', () => {
  it('should parse rspec.xml', async () => {
    const testReportFiles = [path.join(__dirname, 'fixtures/rspec1.xml'), path.join(__dirname, 'fixtures/rspec2.xml')]
    const testFiles = await parseTestReportFiles(testReportFiles)
    expect(testFiles).toEqual([
      { filename: 'spec/a_spec.rb', totalTime: 3, totalTestCases: 2 },
      { filename: 'spec/b_spec.rb', totalTime: 12, totalTestCases: 3 },
      { filename: 'spec/c_spec.rb', totalTime: 13, totalTestCases: 2 },
    ])
  })

  it('should parse cypress.xml', async () => {
    const testReportFiles = [
      path.join(__dirname, 'fixtures/cypress1.xml'),
      path.join(__dirname, 'fixtures/cypress2.xml'),
    ]
    const testFiles = await parseTestReportFiles(testReportFiles)
    expect(testFiles).toEqual([
      { filename: 'cypress/a_spec.ts', totalTime: 6, totalTestCases: 3 },
      { filename: 'cypress/b_spec.ts', totalTime: 4, totalTestCases: 1 },
    ])
  })
})

describe('parseJunitXml', () => {
  it('should parse fixture.xml', async () => {
    const xml = await fs.readFile(path.join(__dirname, 'fixtures/fixture.xml'))
    expect(() => parseJunitXml(xml)).not.toThrow()
  })
})

describe('findTestCasesFromJunitXml', () => {
  it('should return test cases from a testsuites element', () => {
    const junitXml = {
      testsuites: {
        testsuite: [
          {
            testcase: [
              { '@_name': 'test1', '@_time': 1, '@_file': 'file1' },
              { '@_name': 'test2', '@_time': 2, '@_file': 'file2' },
            ],
          },
        ],
      },
    }
    expect(findTestCasesFromJunitXml(junitXml)).toEqual<TestCase[]>([
      { filename: 'file1', time: 1 },
      { filename: 'file2', time: 2 },
    ])
  })

  it('should use the root suite file when test cases do not have file attributes', () => {
    const junitXml = {
      testsuite: [
        {
          '@_file': 'spec/root_spec.rb',
          testcase: [
            { '@_name': 'test1', '@_time': 1 },
            { '@_name': 'test2', '@_time': 2 },
          ],
        },
      ],
    }
    expect(findTestCasesFromJunitXml(junitXml)).toEqual<TestCase[]>([
      { filename: 'spec/root_spec.rb', time: 1 },
      { filename: 'spec/root_spec.rb', time: 2 },
    ])
  })

  it('should return node test root test cases', () => {
    const junitXml = parseJunitXml(`<?xml version="1.0" encoding="utf-8"?>
<testsuites>
  <testcase name="test1" time="1" classname="test" file="src/a.test.ts"/>
  <testcase name="test2" time="2" classname="test" file="./src/b.test.ts"/>
  <testcase name="test3" time="3" classname="test" file="src/a.test.ts"/>
</testsuites>`)

    expect(findTestCasesFromJunitXml(junitXml)).toEqual<TestCase[]>([
      { filename: 'src/a.test.ts', time: 1 },
      { filename: 'src/b.test.ts', time: 2 },
      { filename: 'src/a.test.ts', time: 3 },
    ])
  })

  it('should return test cases', () => {
    const junitXml = {
      testsuite: [
        {
          testcase: [
            { '@_name': 'test1', '@_time': 1, '@_file': 'file1' },
            { '@_name': 'test2', '@_time': 2, '@_file': 'file2' },
            { '@_name': 'test3', '@_time': 3, '@_file': 'file1' },
          ],
        },
        {
          testcase: [
            { '@_name': 'test4', '@_time': 4, '@_file': 'file2' },
            { '@_name': 'test5', '@_time': 5, '@_file': 'file3' },
          ],
        },
      ],
    }
    expect(findTestCasesFromJunitXml(junitXml)).toEqual<TestCase[]>([
      { filename: 'file1', time: 1 },
      { filename: 'file2', time: 2 },
      { filename: 'file1', time: 3 },
      { filename: 'file2', time: 4 },
      { filename: 'file3', time: 5 },
    ])
  })

  it('should return test cases in nested test suites', () => {
    const junitXml = parseJunitXml(`<?xml version="1.0" encoding="utf-8"?>
<testsuites>
  <testsuite name="root">
    <testcase name="test1" time="1" file="file1"/>
    <testsuite name="nested">
      <testcase name="test2" time="2" file="file2"/>
      <testsuite name="deeply nested">
        <testcase name="test3" time="3" file="file3"/>
      </testsuite>
    </testsuite>
  </testsuite>
</testsuites>`)

    expect(findTestCasesFromJunitXml(junitXml)).toEqual<TestCase[]>([
      { filename: 'file1', time: 1 },
      { filename: 'file2', time: 2 },
      { filename: 'file3', time: 3 },
    ])
  })

  it('should normalize file paths', () => {
    const junitXml = {
      testsuite: [
        {
          testcase: [
            { '@_name': 'test1', '@_time': 1, '@_file': 'file1' },
            { '@_name': 'test2', '@_time': 2, '@_file': './file2' },
            { '@_name': 'test3', '@_time': 3, '@_file': './file1' },
          ],
        },
      ],
    }
    expect(findTestCasesFromJunitXml(junitXml)).toEqual<TestCase[]>([
      { filename: 'file1', time: 1 },
      { filename: 'file2', time: 2 },
      { filename: 'file1', time: 3 },
    ])
  })
})

describe('groupTestCasesByTestFile', () => {
  it('should group test cases by file', () => {
    const testCases: TestCase[] = [
      { filename: 'file1', time: 1 },
      { filename: 'file2', time: 2 },
      { filename: 'file1', time: 3 },
      { filename: 'file2', time: 4 },
      { filename: 'file3', time: 5 },
    ]
    expect(groupTestCasesByTestFile(testCases)).toEqual([
      { filename: 'file1', totalTime: 4, totalTestCases: 2 },
      { filename: 'file2', totalTime: 6, totalTestCases: 2 },
      { filename: 'file3', totalTime: 5, totalTestCases: 1 },
    ])
  })
})

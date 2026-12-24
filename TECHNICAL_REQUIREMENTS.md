# Workout Tracker Technical Requirements

Status: requirements only. Do not build until product and technical requirements are confirmed.

This document captures the technical decisions for the first version. Product behavior lives in `REQUIREMENTS.md`.

## Goals

- Run on the user's iPhone 15 Pro.
- Be easy to install.
- Ship updates without losing saved exercises, workouts, sessions, or feedback.
- Keep all workout data on the phone.
- Avoid a custom backend or other backing infrastructure, unless it is trivial.
- Support only this one personal phone. No App Store distribution.

## Why a web app

A native iOS app would need Apple signing. The paid Apple Developer Program membership has expired and will not be renewed for this project.

Free Xcode signing can still install a native app, but that install expires after 7 days. After expiry the app will not open until it is rebuilt and reinstalled from a Mac. That is a poor fit for regular gym use.

A Home Screen web app avoids Apple signing, has no 7-day expiry, and can update in place while keeping local data.

## Recommended stack

| Piece | Choice |
| --- | --- |
| App type | Local-first Progressive Web App |
| Language | TypeScript |
| UI | Mobile-first web UI |
| Storage | IndexedDB on the phone |
| Offline | Service worker cache |
| Install | Safari → Share → Add to Home Screen |
| Updates | Publish new static files; opening the app online loads the new version |
| Hosting | Static files only, such as GitHub Pages |
| Backend | None |
| Backup | JSON export and import |

TypeScript is preferred so the workout, session, plate, and recommendation models stay explicit. A small UI layer is fine. A heavy native-style framework is not required.

## Device and install

Target device: iPhone 15 Pro.

Install steps:

1. Open the app URL in Safari.
2. Tap Share → Add to Home Screen.
3. Launch from the Home Screen icon after that.

Safari is required for iPhone Home Screen install. Chrome and other iOS browsers are not the install path.

The Home Screen app and a Safari tab are separate storage containers. The user should use the Home Screen icon so history stays in one place.

## Hosting and updates

The app is static files: HTML, CSS, JavaScript, icons, manifest, and service worker.

GitHub Pages, or an equivalent static host, is acceptable because it only serves those files. It does not store workout data and is not an application server.

Update flow:

1. Publish a new version of the static files.
2. Open the Home Screen app while the phone has a connection.
3. The service worker fetches the new version.
4. IndexedDB data remains in place.

The service worker cache name or version must change on each release so old files do not stick around.

After the first successful load, the app should work offline at the gym.

If GitHub Pages is used on a free GitHub plan, the repository may need to be public. That is acceptable because the hosted files contain no workout history. History stays on the phone.

## Data and memory

All durable data lives on the phone in IndexedDB:

- Exercise library
- Saved workouts
- Sessions, including recommended loads, adjustments, actual loads, and feedback
- Plate inventories for Group Power, the regular gym, the home bar, and home dumbbells
- Group Power month-block state

App updates must not clear IndexedDB. Schema changes need a versioned migration so old sessions still open.

Deleting the Home Screen icon, clearing website data, or losing the phone can remove local data. The app must include:

- Export backup to a JSON file
- Import / restore from that JSON file

Backup is manual. There is no cloud sync in version 1.

## Offline use

The gym and class flow must work without a network after install:

- Open a saved workout
- Create a session and see recommended weights
- Adjust the plan
- Record actuals and feedback
- View history

A network connection is only needed to install the first time and to receive later updates.

## Out of scope

- Native Swift / SwiftUI app
- Apple Developer Program, TestFlight, or App Store
- Custom API server, database server, or user accounts
- Cloud sync
- Shipping to any device other than this iPhone
- Pulling MOSSA exercise lists or other remote workout catalogs

## First technical version

When building starts, the first version should include:

- Installable Home Screen web app
- Local IndexedDB persistence
- Offline support after first load
- Static hosting for install and updates
- JSON export and import
- Schema versioning for future updates

Do not build yet.

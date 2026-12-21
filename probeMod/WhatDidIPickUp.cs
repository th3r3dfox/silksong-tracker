using BepInEx;
using BepInEx.Configuration;
using BepInEx.Logging;
using HarmonyLib;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using System;
using System.Collections.Generic;
using UnityEngine;

[BepInPlugin("com.brickoyster.whatdidipickup", "WhatDidIPickUp", "1.0.0")]
public class WhatDidIPickUp : BaseUnityPlugin
{
    private ConfigEntry<KeyCode> _printJournalEntries;
    private ConfigEntry<KeyCode> _saveRestorePoint;

    internal static ManualLogSource logger;

    internal static Dictionary<string, bool> persistentBools;
    internal static Dictionary<string, int> persistentInts;

    // Control vars
    private static readonly HashSet<string> ignoredBools = new HashSet<string> { "hasKilled", "disablePause", "disableInventory", "atBench", "isInvincible" };
    private static readonly HashSet<string> ignoredInts = new HashSet<string> { "previousDarkness", "currentInvPane" };
    internal static bool isManualRestore;

    private void Awake()
    {
        _printJournalEntries = base.Config.Bind("General", "Print Journal", KeyCode.Equals, "Key to dump all journal entries to console.");
        _saveRestorePoint = base.Config.Bind("General", "Save Restore Point", KeyCode.JoystickButton0, "Key to save a restore point.");

        logger = Logger;

        persistentBools = new Dictionary<string, bool>();
        persistentInts = new Dictionary<string, int>();

        Harmony.CreateAndPatchAll(typeof(WhatDidIPickUp), null);
        logger.LogInfo("Plugin loaded and initialized.");
    }

    // Force save restore point
    private void SaveRestorePoint()
    {
        isManualRestore = true;

        // Create restore point
        GameManager.instance.CreateRestorePoint(AutoSaveName.NONE);
    }


    // Dump all journal enemies to console
    private void PrintJournalEntries()
    {
        foreach (EnemyJournalRecord allEnemy in EnemyJournalManager.GetAllEnemies())
        {
            string displayName = allEnemy.DisplayName.ToString();
            string wikiName = displayName.Replace(" ", "_");
            var entry = new JObject
            {
                ["act"] = 1,
                ["description"] = allEnemy.Description.ToString().Replace("\u2019", "'"),
                ["flag"] = allEnemy.name,
                ["hornetDescription"] = allEnemy.Notes.ToString().Replace("\u2019", "'"),
                ["icon"] = "journal/" + wikiName + ".png",
                ["id"] = displayName.ToLower().Replace(" ", "-"),
                ["label"] = displayName,
                ["link"] = "https://hollowknight.wiki/w/" + wikiName,
            };
            if (allEnemy.name.Equals("Abyss Mass"))
            {
                entry["mode"] = "steel";
            }
            entry["required"] = allEnemy.KillsRequired;
            entry["type"] = "journal";
            logger.LogInfo("\n" + entry.ToString(Formatting.Indented) + ",");
        }
    }

    private void Update()
    {
        if (Input.GetKeyDown(_printJournalEntries.Value)) { PrintJournalEntries(); }
        if (Input.GetKeyDown(_saveRestorePoint.Value)) { SaveRestorePoint(); }
    }

    private static string GetKey<T>(PersistentItemData<T> itemData)
    {
        return itemData.SceneName + "_" + itemData.ID;
    }

    // Track persistent values
    private static void Track<T>(Dictionary<string, T> values, PersistentItemData<T> itemData)
    {
        values[GetKey(itemData)] = itemData.Value;
    }

    // Print persistent values that changed
    private static void TrackChange<T>(Dictionary<string, T> values, PersistentItemData<T> itemData, string typeName)
    {
        if (values.TryGetValue(GetKey(itemData), out T oldValue) && EqualityComparer<T>.Default.Equals(oldValue, itemData.Value)) { return; }
        logger.LogInfo($"\nPersistent {typeName} changed: [{itemData.SceneName}][{itemData.ID}] = {itemData.Value}");
        Track(values, itemData);
    }

    [HarmonyPostfix]
    [HarmonyPatch(typeof(PersistentBoolItem), "TryGetValue")]
    private static void PostTryGetBool(ref PersistentItemData<bool> newItemData)
    {
        Track(persistentBools, newItemData);
    }

    [HarmonyPostfix]
    [HarmonyPatch(typeof(PersistentBoolItem), "SaveValue")]
    private static void PostSaveBool(PersistentItemData<bool> newItemData)
    {
        TrackChange(persistentBools, newItemData, "Bool");
    }

    [HarmonyPostfix]
    [HarmonyPatch(typeof(PersistentIntItem), "TryGetValue")]
    private static void PostTryGetInt(ref PersistentItemData<int> newItemData)
    {
        Track(persistentInts, newItemData);
    }

    [HarmonyPostfix]
    [HarmonyPatch(typeof(PersistentIntItem), "SaveValue")]
    private static void PostSaveInt(PersistentItemData<int> newItemData)
    {
        TrackChange(persistentInts, newItemData, "Int");
    }

    // Print player data changes
    [HarmonyPostfix]
    [HarmonyPatch(typeof(PlayerData), "SetBool")]
    private static void PostSetBool(string boolName, bool value)
    {
        if (ignoredBools.Contains(boolName)) { return; }
        logger.LogInfo($"\nPlayerData SetBool: {boolName} = {value}");
    }

    [HarmonyPostfix]
    [HarmonyPatch(typeof(PlayerData), "SetInt")]
    private static void PostSetInt(string intName, int value)
    {
        if (ignoredInts.Contains(intName)) { return; }
        logger.LogInfo($"\nPlayerData SetInt: {intName} = {value}");
    }

    [HarmonyPostfix]
    [HarmonyPatch(typeof(PlayerData), "SetFloat")]
    private static void PostSetFloat(string floatName, float value)
    {
        logger.LogInfo($"\nPlayerData SetFloat: {floatName} = {value}");
    }

    [HarmonyPostfix]
    [HarmonyPatch(typeof(PlayerData), "SetString")]
    private static void PostSetString(string stringName, string value)
    {
        logger.LogInfo($"\nPlayerData SetString: {stringName} = {value}");
    }

    // Print quest info
    [HarmonyPostfix]
    [HarmonyPatch(typeof(QuestManager), "ShowQuestAccepted")]
    private static void PostShowQuestAccepted(FullQuestBase quest)
    {
        logger.LogInfo("\nQuest accepted: " + quest.DisplayName + "(" + quest.name + ").");
    }

    // Saves manual restore points as ones that the game does not trim
    [HarmonyPrefix]
    [HarmonyPatch(typeof(GameManager), "DoSaveRestorePoint")]
    private static bool PreDoSaveRestorePoint(GameManager __instance, int saveSlot, AutoSaveName autoSaveName, SaveGameData saveData, Action<bool> callback)
    {
        if (!isManualRestore)
        {
            return true;
        }

        try
        {
            // The game names the file itself. It only keeps the newest untrimmed restore point of each
            // identifier, so every manual one needs its own.
            string identifier = $"UserRestorePoint_{DateTime.Now:yyyy-MM-dd_HH-mm-ss}";
            RestorePointData restorePointData = new RestorePointData(saveData, autoSaveName);
            restorePointData.SetVersion();
            restorePointData.SetDateString();
            string jsonData = SaveDataUtility.SerializeSaveData(restorePointData);
            byte[] bytesForSaveJson = __instance.GetBytesForSaveJson(jsonData);
            Platform.Current.CreateSaveRestorePoint(saveSlot, identifier, true, false, bytesForSaveJson, callback);
            logger.LogInfo($"\nManual restore point created: {identifier} in slot {saveSlot}.");
            return false; // Skip original method
        }
        catch (Exception e)
        {
            logger.LogError($"\nFailed to create a manual restore point, so a normal one is created instead: {e}");
            return true;
        }
        finally
        {
            isManualRestore = false;
        }
    }
}